'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { fb, isConfigured } from '@/lib/firebase';
import { ks, toMillis } from '@/lib/format';
import { LangSwitch, ago, pick, useT } from '@/lib/i18n';
import { OPEN_STATUSES, billLines, billTotal } from '@/lib/bill';
import NotConfigured from '@/components/NotConfigured';
import DishPhoto from '@/components/DishPhoto';

const STATUS = {
  new: { label: 'c_stNew', step: 1 },
  preparing: { label: 'c_stPreparing', step: 2 },
  served: { label: 'c_stServed', step: 3 },
};

export default function TablePage({ params }) {
  const rid = decodeURIComponent(params.rid);
  const table = Number.parseInt(params.table, 10);
  const storeKey = `orders:${rid}:${table}`;
  const { lang, t } = useT();

  const [restaurant, setRestaurant] = useState(undefined); // undefined = loading, null = not found
  const [menu, setMenu] = useState([]);
  const [cart, setCart] = useState({});
  const [cat, setCat] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [orderIds, setOrderIds] = useState([]);
  const [orders, setOrders] = useState({});

  // Restaurant info + live menu (sold-out items disappear instantly)
  useEffect(() => {
    if (!isConfigured) return;
    const { db } = fb();
    const u1 = onSnapshot(
      doc(db, 'restaurants', rid),
      { includeMetadataChanges: true },
      (s) => {
        if (s.exists()) setRestaurant(s.data());
        // Not found in the offline cache only: we don't know yet, keep waiting for the server.
        else if (s.metadata.fromCache) setRestaurant((r) => (r === undefined ? 'offline' : r));
        else setRestaurant(null);
      },
      () => setRestaurant('offline')
    );
    const u2 = onSnapshot(collection(db, 'restaurants', rid, 'menu'), (s) =>
      setMenu(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => {
      u1();
      u2();
    };
  }, [rid]);

  // Orders this phone placed at this table
  useEffect(() => {
    try {
      setOrderIds(JSON.parse(localStorage.getItem(storeKey) || '[]'));
    } catch {}
  }, [storeKey]);

  useEffect(() => {
    if (!isConfigured || !orderIds.length) return;
    const { db } = fb();
    const unsubs = orderIds.map((id) =>
      onSnapshot(
        doc(db, 'restaurants', rid, 'orders', id),
        { includeMetadataChanges: true },
        (s) =>
          setOrders((o) => ({
            ...o,
            [id]: s.exists() ? { id, ...s.data({ serverTimestamps: 'estimate' }), pending: s.metadata.hasPendingWrites } : null,
          })),
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [orderIds, rid]);

  // The table's open bill: every order sent from this table (from any phone) since its last
  // checkout. Checkout marks them paid, so the next customers at the table start fresh.
  const [tableOrders, setTableOrders] = useState([]);
  useEffect(() => {
    if (!isConfigured || !(table >= 1)) return;
    const { db } = fb();
    const q = query(
      collection(db, 'restaurants', rid, 'orders'),
      where('table', '==', table),
      where('status', 'in', OPEN_STATUSES)
    );
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (s) =>
        setTableOrders(
          s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }), pending: d.metadata.hasPendingWrites }))
        ),
      () => {}
    );
  }, [rid, table]);

  // "Order cancelled" notices show for 90 seconds from when this phone first sees the
  // cancellation (phone time, so a wrong phone clock doesn't matter). The first-seen time is
  // remembered, so reloading the page doesn't bring an old notice back.
  const CANCEL_SHOW_MS = 90 * 1000;
  const cancelSeenKey = `cancelSeen:${rid}:${table}`;
  const [cancelSeen, setCancelSeen] = useState({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    try {
      setCancelSeen(JSON.parse(localStorage.getItem(cancelSeenKey) || '{}'));
    } catch {}
  }, [cancelSeenKey]);

  useEffect(() => {
    const fresh = Object.values(orders).filter((o) => o && o.status === 'cancelled' && !cancelSeen[o.id]);
    if (!fresh.length) return;
    const next = { ...cancelSeen };
    fresh.forEach((o) => (next[o.id] = Date.now()));
    setCancelSeen(next);
    setNow(Date.now());
    try {
      localStorage.setItem(cancelSeenKey, JSON.stringify(next));
    } catch {}
  }, [orders, cancelSeen, cancelSeenKey]);

  const showCancel = (o) => cancelSeen[o.id] !== undefined && now - cancelSeen[o.id] < CANCEL_SHOW_MS;
  const cancelVisible = Object.values(orders).some((o) => o && o.status === 'cancelled' && showCancel(o));

  // Tick once a second only while a notice is on screen, so it disappears on time.
  useEffect(() => {
    if (!cancelVisible) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [cancelVisible]);

  // Every item is shown; sold-out ones stay on the menu, faded, and can't be added.
  const items = useMemo(() => [...menu].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), [menu]);
  const byId = useMemo(
    () => Object.fromEntries(items.filter((m) => m.available !== false).map((m) => [m.id, m])),
    [items]
  );
  const menuPrices = useMemo(() => Object.fromEntries(items.map((m) => [m.id, m.price])), [items]);
  const cats = useMemo(() => {
    const list = [];
    for (const m of items) {
      const en = m.category || 'Menu';
      if (!list.find((c) => c.en === en)) list.push({ en, my: m.categoryMy || '' });
    }
    return list;
  }, [items]);
  const activeCat = cat && cats.find((c) => c.en === cat) ? cat : cats[0]?.en;

  // All categories are shown as one continuous list. The category bar sticks to the top,
  // highlights the section being scrolled through, and jumps to a section when tapped.
  const navRef = useRef(null);
  const jumpingRef = useRef(0);

  useEffect(() => {
    if (!cats.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (Date.now() < jumpingRef.current) return; // ignore while a tap-jump is animating
      const navBottom = navRef.current ? navRef.current.getBoundingClientRect().bottom : 0;
      let current = cats[0].en;
      cats.forEach((c, i) => {
        const el = document.getElementById(`cat-${i}`);
        if (el && el.getBoundingClientRect().top - navBottom <= 12) current = c.en;
      });
      // At the very bottom, the last (possibly short) section is the active one.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = cats[cats.length - 1].en;
      }
      setCat((prev) => (prev === current ? prev : current));
    };
    // At most one check per screen refresh, however fast the scroll events arrive.
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [cats]);

  // Keep the highlighted category button visible in the horizontally scrolling bar.
  // Skipped during a tap-jump: two smooth scrolls at once make Chrome cancel the page scroll.
  function centerChip(btn, behavior) {
    const nav = navRef.current;
    if (nav && btn) nav.scrollTo({ left: btn.offsetLeft - nav.clientWidth / 2 + btn.offsetWidth / 2, behavior });
  }
  useEffect(() => {
    if (Date.now() < jumpingRef.current) return;
    centerChip(navRef.current?.querySelector('[aria-pressed="true"]'), 'smooth');
  }, [activeCat]);

  function jumpTo(i, en, btn) {
    jumpingRef.current = Date.now() + 900;
    setCat(en);
    centerChip(btn, 'auto');
    const el = document.getElementById(`cat-${i}`);
    if (!el) return;
    const navH = navRef.current ? navRef.current.offsetHeight : 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - navH - 4, behavior: 'smooth' });
  }

  const cartLines = Object.entries(cart)
    .filter(([id, q]) => q > 0 && byId[id])
    .map(([id, qty]) => ({ ...byId[id], qty }));
  const count = cartLines.reduce((a, l) => a + l.qty, 0);
  const total = cartLines.reduce((a, l) => a + l.qty * l.price, 0);

  const change = (id, d) =>
    setCart((c) => {
      const q = Math.max(0, (c[id] || 0) + d);
      const next = { ...c, [id]: q };
      if (!q) delete next[id];
      return next;
    });

  // Orders at this table that are open (sent, preparing, or served and not checked out), newest first.
  const activeOrders = [...tableOrders].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  const bill = billLines([...activeOrders].reverse(), menuPrices);

  // "Your order" is its own screen: the order being put together (review + send) and the
  // status of orders already sent. It gets a #order history entry, so the phone's Back
  // button returns to the menu, at the same scroll position the customer left.
  const menuScrollRef = useRef(0);
  const lastSentRef = useRef(null);

  function openReview() {
    menuScrollRef.current = window.scrollY;
    try {
      history.pushState({ order: true }, '', '#order');
    } catch {}
    setReviewing(true);
    window.scrollTo(0, 0);
  }
  function backToMenu() {
    setReviewing(false);
    const y = menuScrollRef.current;
    setTimeout(() => {
      window.scrollTo(0, y);
      window.dispatchEvent(new Event('scroll'));
    }, 0);
  }
  function closeReview() {
    if (window.location.hash === '#order') history.back(); // popstate below finishes it
    else backToMenu();
  }
  useEffect(() => {
    const onPop = () => (window.location.hash === '#order' ? setReviewing(true) : backToMenu());
    window.addEventListener('popstate', onPop);
    // Opened or reloaded directly on #order: start on the menu.
    if (window.location.hash === '#order') history.replaceState(null, '', window.location.pathname);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Nothing left to show (cart emptied, no orders in progress): go back to the menu.
  // An order that was just sent counts as in progress until its status arrives.
  const justSentLoading = lastSentRef.current && orders[lastSentRef.current] === undefined;
  useEffect(() => {
    if (reviewing && count === 0 && activeOrders.length === 0 && !justSentLoading) closeReview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewing, count, activeOrders.length, justSentLoading]);

  function send() {
    if (!cartLines.length) return;
    const { db } = fb();
    const ref = doc(collection(db, 'restaurants', rid, 'orders'));
    const ids = [ref.id, ...orderIds].slice(0, 5);
    try {
      localStorage.setItem(storeKey, JSON.stringify(ids));
    } catch {}
    const data = {
      table,
      items: cartLines.map((l) => ({ id: l.id, nameEn: l.nameEn, nameMy: l.nameMy || '', price: l.price, qty: l.qty })),
      total,
      note: note.trim().slice(0, 200),
      status: 'new',
      createdAt: serverTimestamp(),
    };
    setOrderIds(ids);
    setCart({});
    setNote('');
    setError('');
    // Stay on this screen: the new order's status card appears at the top.
    lastSentRef.current = ref.id;
    window.scrollTo(0, 0);
    // Not awaited: if the internet is down, Firestore queues the order and sends it when back online.
    setDoc(ref, data).catch(() => {
      setError('c_sendFail');
    });
  }

  if (!isConfigured) return <NotConfigured />;
  if (restaurant === undefined) return <main className="wrap center"><p className="muted">{t('c_loadingMenu')}</p></main>;
  if (restaurant === 'offline') {
    return (
      <main className="wrap center">
        <div className="sheet">
          <LangSwitch />
          <h1 className="h2">{t('c_waitNet')}</h1>
          <p className="muted">{t('c_waitNetDesc')}</p>
        </div>
      </main>
    );
  }
  if (restaurant === null || !(table >= 1 && table <= (restaurant.tables || 0))) {
    return (
      <main className="wrap center">
        <div className="sheet">
          <LangSwitch />
          <h1 className="h2">{t('c_badQr')}</h1>
          <p className="muted">{t('c_badQrDesc')}</p>
        </div>
      </main>
    );
  }

  // One cancellation notice at most, however many orders were cancelled.
  const cancelNotice = cancelVisible && (
    <div className="notice breathe" role="status">
      {t('c_cancelled')}
    </div>
  );

  const statusCard = (o) => {
    const st = STATUS[o.status];
    return (
      <section key={o.id} className="sheet">
        <div className="t-top">
          <b>{o.pending ? t('c_sending') : t(st.label)}</b>
          <span className="muted small">{ago(o.createdAt, t)}</span>
        </div>
        <div className="steps">
          {['c_stepSent', 'c_stepPreparing', 'c_stepServed'].map((s, i) => (
            <div key={s} className={`step ${st.step > i ? 'on' : ''} ${st.step === i + 1 && o.status !== 'served' ? 'current' : ''}`}>
              <i />
              {t(s)}
            </div>
          ))}
        </div>
        <div className="t-items">
          {o.items.map((i) => (
            <div key={i.id}>
              <span className="qx num">{i.qty}×</span>
              <span>{pick(lang, i.nameEn, i.nameMy)}</span>
            </div>
          ))}
        </div>
        <div className="total">
          <span>{t('c_orderTotal')}</span>
          <span className="num">{ks(o.total)}</span>
        </div>
      </section>
    );
  };

  // ---------- "Your order" screen: review + send, and status of sent orders ----------
  if (reviewing && (cartLines.length > 0 || activeOrders.length > 0 || justSentLoading)) {
    return (
      <>
        <main className="wrap">
          <header className="review-head">
            <button className="btn ghost sm" onClick={closeReview}>← Back to menu</button>
            <div className="head-right">
            <LangSwitch />
            <div className="table-pill">
              <small>Table</small>
              <b className="num">{table}</b>
            </div>
            </div>
          </header>
          <div>
            <h1 className="h1">Your order</h1>
            <p className="muted">
              {restaurant.nameEn} · Table {table}
            </p>
          </div>

          {cancelNotice}
          {error && <div className="notice">{t(error)}</div>}

          {cartLines.length > 0 && (
          <>
          <h2 className="h2">{t('c_notSent')}</h2>
          <section className="sheet">
            {cartLines.map((l) => (
              <div key={l.id} className="item">
                <div className="item-txt">
                  {l.nameMy && <span className="item-my">{l.nameMy}</span>}
                  <span className="item-en">{l.nameEn}</span>
                  <span className="desc num">{t('c_each', { price: ks(l.price) })}</span>
                  <span className="num" style={{ fontWeight: 700 }}>{ks(l.qty * l.price)}</span>
                </div>
                <div className="stepper">
                  <button onClick={() => change(l.id, -1)} aria-label={`Remove one ${l.nameEn}`}>−</button>
                  <span className="q num">{l.qty}</span>
                  <button className="add" onClick={() => change(l.id, 1)} aria-label={`Add one more ${l.nameEn}`}>+</button>
                </div>
              </div>
            ))}
            <div className="total">
              <span>{t('total')}</span>
              <span className="num">{ks(total)}</span>
            </div>
          </section>

          <label className="field" htmlFor="note">
            {t('c_note')}
            <textarea id="note" maxLength={200} placeholder={t('c_notePh')} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          </>
          )}

          {activeOrders.length > 0 && (
            <>
              <h2 className="h2">{t('c_orderStatus')}</h2>
              {activeOrders.map(statusCard)}

              <h2 className="h2">
                {t('c_bill')}
              </h2>
              <section className="sheet">
                {bill.map((l) => (
                  <div key={`${l.id}@${l.price}`} className="line">
                    <span className="qx num">{l.qty}×</span>
                    <span>
                      {pick(lang, l.nameEn, l.nameMy)}
                    </span>
                    <span className="num">{ks(l.qty * l.price)}</span>
                  </div>
                ))}
                <div className="total">
                  <span>{t('c_toPay')}</span>
                  <span className="num">{ks(billTotal(bill))}</span>
                </div>
                <div className="pay">
                  <b>{t('c_finished')}</b>
                  <p className="desc">
                    {t('c_checkoutAsk', { n: table })} {restaurant.paymentNote || t('c_payDefault')}
                  </p>
                </div>
              </section>
            </>
          )}
        </main>

        {cartLines.length > 0 && (
          <div className="cartbar">
            <div>
              <div>
                <div className="desc">{count > 1 ? t('c_items', { n: count }) : t('c_item')}</div>
                <b className="num" style={{ fontSize: 18 }}>{ks(total)}</b>
              </div>
              <button className="btn" onClick={send}>{t('c_send')}</button>
            </div>
          </div>
        )}
      </>
    );
  }

  // ---------- Menu screen ----------
  return (
    <>
      <main className="wrap">
        <header className="shop">
          <div>
            <h1 className="h1">{restaurant.nameEn}</h1>
            {restaurant.nameMy && <div className="my muted">{restaurant.nameMy}</div>}
          </div>
          <div className="head-right">
            <LangSwitch />
            {activeOrders.length > 0 && (
              <button className="btn jade sm" onClick={openReview}>
                {t('c_orderStatus')}
              </button>
            )}
            <div className="table-pill">
              <small>Table</small>
              <b className="num">{table}</b>
            </div>
          </div>
        </header>

        {cancelNotice}
        {error && <div className="notice">{t(error)}</div>}

        {items.length === 0 ? (
          <p className="muted">{t('c_menuEmpty')}</p>
        ) : (
          <>
            <nav className="cats" aria-label={t('c_menuSections')} ref={navRef}>
              {cats.map((c, i) => (
                <button key={c.en} aria-pressed={c.en === activeCat} onClick={(e) => jumpTo(i, c.en, e.currentTarget)}>
                  {pick(lang, c.en, c.my)}
                </button>
              ))}
            </nav>
            {cats.map((c, ci) => (
            <section key={c.en} id={`cat-${ci}`} className="menu-section" aria-labelledby={`cat-h-${ci}`}>
              <h2 id={`cat-h-${ci}`} className="h2" style={{ padding: '6px 0' }}>
                {pick(lang, c.en, c.my)}{' '}
                {c.my && <span className={`muted small ${lang === 'my' ? '' : 'my'}`} style={{ fontWeight: 400 }}>{lang === 'my' ? c.en : c.my}</span>}
              </h2>
              {items
                .filter((m) => (m.category || 'Menu') === c.en)
                .map((m) => {
                  const q = cart[m.id] || 0;
                  const out = m.available === false;
                  return (
                    <div key={m.id} className={`item with-photo ${out ? 'out' : ''}`}>
                      <DishPhoto src={m.photo} name={m.nameEn} />
                      <div className="item-txt">
                        {m.nameMy && <span className="item-my">{m.nameMy}</span>}
                        <span className="item-en">{m.nameEn}</span>
                        {m.description && <span className="desc">{m.description}</span>}
                        <span className="num" style={{ fontWeight: 700 }}>{ks(m.price)}</span>
                      </div>
                      {out ? (
                        <div className="stepper">
                          <button className="out-btn" disabled aria-label={`${m.nameEn} is out of stock`}>{t('c_outOfStock')}</button>
                        </div>
                      ) : (
                      <div className="stepper">
                        {q > 0 && (
                          <>
                            <button onClick={() => change(m.id, -1)} aria-label={`Remove one ${m.nameEn}`}>−</button>
                            <span className="q num">{q}</span>
                          </>
                        )}
                        <button className="add" onClick={() => change(m.id, 1)} aria-label={`Add ${m.nameEn}`}>+</button>
                      </div>
                      )}
                    </div>
                  );
                })}
            </section>
            ))}
          </>
        )}
      </main>

      {count > 0 && !reviewing && (
        <div className="cartbar">
          <div>
            <div>
              <div className="desc">{count > 1 ? t('c_items', { n: count }) : t('c_item')}</div>
              <b className="num" style={{ fontSize: 18 }}>{ks(total)}</b>
            </div>
            <button className="btn" onClick={openReview}>
              {t('c_review')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
