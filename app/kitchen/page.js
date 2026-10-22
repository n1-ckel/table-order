'use client';

import { useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore';
import { fb, isConfigured } from '@/lib/firebase';
import { useStaff } from '@/lib/useStaff';
import { ks, timeAgo, toMillis } from '@/lib/format';
import { OPEN_STATUSES, billLines, billTotal } from '@/lib/bill';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';

export default function KitchenPage() {
  const staff = useStaff();
  if (!isConfigured) return <NotConfigured />;
  if (staff.loading) return <main className="wrap center"><p className="muted">Loading…</p></main>;
  if (!staff.user) return <LoginForm title="Kitchen screen" />;
  if (!staff.restaurantId) {
    return (
      <main className="wrap center">
        <div className="sheet">
          <h1 className="h2">No restaurant linked to this account</h1>
          <p>Set up your restaurant first on the <a href="/admin">Menu &amp; settings</a> page.</p>
          <button className="btn ghost" onClick={() => signOut(fb().auth)}>Log out</button>
        </div>
      </main>
    );
  }
  return <Kitchen rid={staff.restaurantId} />;
}

// Orders end at Served. Payment happens once per table, at checkout.
const NEXT = {
  new: { to: 'preparing', label: 'Start preparing', cls: 'btn sm' },
  preparing: { to: 'served', label: 'Mark served', cls: 'btn jade sm' },
};

const STATUS_LABEL = { new: 'New', preparing: 'Preparing', served: 'Served' };

function Kitchen({ rid }) {
  const [restaurant, setRestaurant] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [prices, setPrices] = useState(null);
  const [offline, setOffline] = useState(false);
  const [sound, setSound] = useState(false);
  const [awake, setAwake] = useState(false);
  const [flash, setFlash] = useState(() => new Set());
  const [error, setError] = useState('');
  const [tab, setTab] = useState('orders');
  const [selected, setSelected] = useState(null); // table number whose bill is open
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [, tick] = useState(0);
  const audioRef = useRef(null);
  const soundRef = useRef(false);
  soundRef.current = sound;

  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const { db } = fb();
    const u1 = onSnapshot(doc(db, 'restaurants', rid), (s) => setRestaurant(s.data() || null));
    const u2 = onSnapshot(collection(db, 'restaurants', rid, 'menu'), (s) =>
      setPrices(Object.fromEntries(s.docs.map((d) => [d.id, d.data().price])))
    );
    let first = true;
    const q = query(collection(db, 'restaurants', rid, 'orders'), orderBy('createdAt', 'desc'), limit(300));
    const u3 = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setOffline(snap.metadata.fromCache);
        if (!first) {
          const fresh = snap
            .docChanges()
            .filter((c) => c.type === 'added')
            .map((c) => ({ id: c.doc.id, ...c.doc.data({ serverTimestamps: 'estimate' }) }))
            .filter((o) => o.status === 'new' && Date.now() - toMillis(o.createdAt) < 5 * 60000);
          if (fresh.length) {
            setFlash((f) => new Set([...f, ...fresh.map((o) => o.id)]));
            beep();
          }
        }
        first = false;
        setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })));
        setLoaded(true);
      },
      () => setError("Can't load orders. Check that this account is linked to the restaurant.")
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [rid]);

  function beep() {
    const ctx = audioRef.current;
    if (!soundRef.current || !ctx) return;
    const t = ctx.currentTime;
    [0, 0.2].forEach((off, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime(0.35, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t + off);
      o.stop(t + off + 0.2);
    });
  }

  function toggleSound() {
    try {
      audioRef.current = audioRef.current || new (window.AudioContext || window.webkitAudioContext)();
      audioRef.current.resume();
    } catch {}
    const on = !sound;
    setSound(on);
    soundRef.current = on;
    if (on) beep();
  }

  async function keepAwake() {
    try {
      await navigator.wakeLock.request('screen');
      setAwake(true);
    } catch {
      setError("This device won't keep the screen on automatically. Turn off auto-lock in its settings.");
    }
  }

  async function setStatus(id, status) {
    setFlash((f) => {
      const n = new Set(f);
      n.delete(id);
      return n;
    });
    try {
      await updateDoc(doc(fb().db, 'restaurants', rid, 'orders', id), { status, updatedAt: serverTimestamp() });
    } catch {
      setError("Couldn't update that order. Try again.");
    }
  }

  const priceMismatch = (o) =>
    prices && o.items.some((i) => prices[i.id] !== undefined && prices[i.id] !== i.price);

  const byOldest = (a, b) => toMillis(a.createdAt) - toMillis(b.createdAt);
  const lane = (s) => orders.filter((o) => o.status === s).sort(byOldest);
  const inKitchen = orders.filter((o) => NEXT[o.status]).length;

  // Open bills: every order a table has sent since its last checkout.
  const bills = {};
  for (const o of orders.filter((x) => OPEN_STATUSES.includes(x.status)).sort(byOldest)) {
    (bills[o.table] = bills[o.table] || []).push(o);
  }
  const openTables = Object.keys(bills).length;
  const tableCount = Math.max(restaurant?.tables || 0, ...Object.keys(bills).map(Number));

  function openBill(n) {
    setSelected(n);
    setConfirming(false);
  }

  async function checkout(n) {
    const list = bills[n] || [];
    if (!list.length) return;
    setBusy(true);
    setError('');
    const lines = billLines(list);
    const { db } = fb();
    const rref = doc(collection(db, 'restaurants', rid, 'receipts'));
    const data = {
      table: n,
      items: lines,
      total: billTotal(lines),
      orderIds: list.map((o) => o.id),
      restaurantName: restaurant?.nameEn || '',
      restaurantNameMy: restaurant?.nameMy || '',
      createdAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(rref, data);
    list.forEach((o) =>
      batch.update(doc(db, 'restaurants', rid, 'orders', o.id), { status: 'paid', updatedAt: serverTimestamp() })
    );
    try {
      await batch.commit();
      setReceipt({ ...data, id: rref.id, createdAt: new Date() });
      setSelected(null);
      setConfirming(false);
    } catch {
      setError("Couldn't check out this table. Check the connection and try again.");
    }
    setBusy(false);
  }

  const bill = selected !== null ? bills[selected] || [] : [];
  const lines = billLines(bill);
  const unserved = bill.filter((o) => o.status !== 'served').length;

  return (
    <>
      <main className="wide no-print">
        <header className="between">
          <div>
            <span className="label">Kitchen screen</span>
            <h1 className="h1">{restaurant?.nameEn || '…'}</h1>
          </div>
          <div className="stats">
            <span>In the kitchen <b className="num">{inKitchen}</b></span>
            <span>Open tables <b className="num">{openTables}</b></span>
            <button className="btn ghost sm" onClick={toggleSound}>{sound ? 'Sound on' : 'Turn on sound'}</button>
            {!awake && <button className="btn ghost sm" onClick={keepAwake}>Keep screen on</button>}
            <button className="btn ghost sm" onClick={() => signOut(fb().auth)}>Log out</button>
          </div>
        </header>

        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'orders'} onClick={() => setTab('orders')}>Orders</button>
          <button role="tab" aria-selected={tab === 'tables'} onClick={() => setTab('tables')}>
            Tables &amp; bills{openTables ? ` (${openTables})` : ''}
          </button>
        </div>

        {offline && loaded && (
          <div className="notice">No internet. Showing the last orders received; new orders will appear when the connection is back.</div>
        )}
        {error && <div className="notice">{error}</div>}
        {!loaded && !error && <div className="notice info">Loading orders…</div>}

        {tab === 'orders' && (
          <div className="lanes">
            {[
              ['new', 'New', 'No new orders.'],
              ['preparing', 'Preparing', 'Nothing being prepared.'],
              // Served orders leave the kitchen and only appear on the table's bill (Tables & bills).
            ].map(([key, title, empty]) => {
              const list = lane(key);
              return (
                <section key={key} className={`lane ${key}`}>
                  <div className="lane-h">
                    <span>{title}</span>
                    <span className="count num">{list.length}</span>
                  </div>
                  {list.length === 0 && <div className="empty">{empty}</div>}
                  {list.map((o) => (
                    <article key={o.id} className={`ticket ${o.status} ${flash.has(o.id) ? 'flash' : ''}`}>
                      <div className="t-top">
                        <b>Table {o.table}</b>
                        <span className="muted small">{timeAgo(o.createdAt)}</span>
                      </div>
                      <div className="t-items">
                        {o.items.map((i) => (
                          <div key={i.id}>
                            <span className="qx num">{i.qty}×</span>
                            <span>
                              {i.nameEn} <span className="my muted small">{i.nameMy}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                      {o.note && <div className="t-note">{o.note}</div>}
                      {priceMismatch(o) && <span className="chip">Prices differ from menu · check total</span>}
                      <div className="between">
                        <b className="num">{ks(o.total)}</b>
                        <div className="row">
                          {o.status === 'new' && (
                            <button className="btn danger sm" onClick={() => setStatus(o.id, 'cancelled')}>Cancel</button>
                          )}
                          {NEXT[o.status] ? (
                            <button className={NEXT[o.status].cls} onClick={() => setStatus(o.id, NEXT[o.status].to)}>
                              {NEXT[o.status].label}
                            </button>
                          ) : (
                            <button className="btn ghost sm" onClick={() => { setTab('tables'); openBill(o.table); }}>
                              Table {o.table} bill
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </section>
              );
            })}
          </div>
        )}

        {tab === 'tables' && (
          <div className="tables-view">
            <div className="table-grid">
              {Array.from({ length: tableCount }, (_, i) => i + 1).map((n) => {
                const list = bills[n];
                const t = list ? billTotal(billLines(list)) : 0;
                const waiting = list ? list.filter((o) => o.status !== 'served').length : 0;
                return (
                  <button
                    key={n}
                    className={`table-tile ${list ? 'open' : ''}`}
                    aria-pressed={selected === n}
                    onClick={() => (list ? openBill(n) : null)}
                    disabled={!list}
                  >
                    <span className="label">Table</span>
                    <b className="num">{n}</b>
                    {list ? (
                      <>
                        <span className="num">{ks(t)}</span>
                        <span className="small muted">
                          {list.length} order{list.length > 1 ? 's' : ''}
                          {waiting ? ` · ${waiting} in kitchen` : ''}
                        </span>
                      </>
                    ) : (
                      <span className="small muted">Free</span>
                    )}
                  </button>
                );
              })}
            </div>

            <section className="sheet bill-panel">
              {selected === null || !bill.length ? (
                <p className="muted">
                  {openTables
                    ? 'Pick a table to see its bill and check it out.'
                    : 'No open bills. A table gets a bill as soon as it sends its first order.'}
                </p>
              ) : (
                <>
                  <div className="between">
                    <h2 className="h2">Table {selected} bill</h2>
                    <span className="muted small">
                      {bill.length} order{bill.length > 1 ? 's' : ''} · since {timeAgo(bill[0].createdAt)}
                    </span>
                  </div>
                  {lines.map((l) => (
                    <div key={`${l.id}@${l.price}`} className="line">
                      <span className="qx num">{l.qty}×</span>
                      <span>
                        {l.nameEn} <span className="my muted small">{l.nameMy}</span>
                        <span className="muted small num"> · {ks(l.price)}</span>
                      </span>
                      <span className="num">{ks(l.qty * l.price)}</span>
                    </div>
                  ))}
                  <div className="total">
                    <span>Total</span>
                    <span className="num">{ks(billTotal(lines))}</span>
                  </div>
                  <div className="small muted">
                    {bill.map((o) => (
                      <div key={o.id}>
                        Order {timeAgo(o.createdAt)} · {STATUS_LABEL[o.status]} · <span className="num">{ks(o.total)}</span>
                      </div>
                    ))}
                  </div>
                  {unserved > 0 && (
                    <div className="notice">
                      {unserved} order{unserved > 1 ? 's are' : ' is'} still in the kitchen. Checking out now includes {unserved > 1 ? 'them' : 'it'} on the receipt.
                    </div>
                  )}
                  {!confirming ? (
                    <button className="btn" onClick={() => setConfirming(true)}>Check out</button>
                  ) : (
                    <div className="row">
                      <button className="btn ghost grow" onClick={() => setConfirming(false)} disabled={busy}>Back</button>
                      <button className="btn jade grow" onClick={() => checkout(selected)} disabled={busy}>
                        {busy ? 'Checking out…' : `Confirm · paid ${ks(billTotal(lines))}`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {receipt && <Receipt receipt={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

function Receipt({ receipt, onClose }) {
  const d = receipt.createdAt instanceof Date ? receipt.createdAt : new Date();
  const when = d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="receipt-overlay" role="dialog" aria-label={`Receipt for table ${receipt.table}`}>
      <div className="receipt-wrap">
        <div className="receipt">
          <div className="r-center">
            <b className="r-name">{receipt.restaurantName}</b>
            {receipt.restaurantNameMy && <div className="my">{receipt.restaurantNameMy}</div>}
          </div>
          <div className="r-rule" />
          <div className="r-row"><span>Receipt</span><span>#{receipt.id.slice(0, 6).toUpperCase()}</span></div>
          <div className="r-row"><span>Table</span><span>{receipt.table}</span></div>
          <div className="r-row"><span>Date</span><span>{when}</span></div>
          <div className="r-rule" />
          {receipt.items.map((l) => (
            <div key={`${l.id}@${l.price}`} className="r-item">
              <div className="r-row">
                <span>{l.qty} × {l.nameEn}</span>
                <span>{ks(l.qty * l.price)}</span>
              </div>
              {l.nameMy && <div className="my r-sub">{l.nameMy}</div>}
              {l.qty > 1 && <div className="r-sub">@ {ks(l.price)}</div>}
            </div>
          ))}
          <div className="r-rule" />
          <div className="r-row r-total"><span>TOTAL</span><span>{ks(receipt.total)}</span></div>
          <div className="r-row"><span>Status</span><span>PAID</span></div>
          <div className="r-rule" />
          <div className="r-center r-sub">Thank you! · ကျေးဇူးတင်ပါသည်</div>
        </div>
        <div className="row no-print">
          <button className="btn ghost grow" onClick={onClose}>Done</button>
          <button className="btn grow" onClick={() => window.print()}>Print receipt</button>
        </div>
      </div>
    </div>
  );
}
