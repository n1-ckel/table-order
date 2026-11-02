'use client';

import { useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  collection, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp,
} from 'firebase/firestore';
import { fb } from '@/lib/staffFirebase';
import { ks, toMillis } from '@/lib/format';
import { LangSwitch, ago, pick, useT } from '@/lib/i18n';
import { OPEN_STATUSES, billCorrected, billLines, billTotal } from '@/lib/bill';
import StaffGate from '@/components/StaffGate';
import SoldOutPanel from '@/components/SoldOutPanel';
import { can } from '@/lib/roles';
import ScreenLinks from '@/components/ScreenLinks';
import Receipt from '@/components/Receipt';

export default function CashierPage() {
  return <StaffGate title="t_cashier" need="cashier">{(rid, staff) => <Cashier rid={rid} staff={staff} />}</StaffGate>;
}

const STATUS_LABEL = { new: 'st_new', preparing: 'st_preparing', served: 'st_served' };

function Cashier({ rid, staff }) {
  const [soldOut, setSoldOut] = useState(false);
  const [restaurant, setRestaurant] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null); // table number whose bill is open
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [costs, setCosts] = useState({});
  const [prices, setPrices] = useState(null); // current menu prices: the bill is priced from these
  const [, tick] = useState(0);
  const { lang, t } = useT();

  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const { db } = fb();
    const u1 = onSnapshot(doc(db, 'restaurants', rid), (s) => setRestaurant(s.data() || null));
    const q = query(collection(db, 'restaurants', rid, 'orders'), orderBy('createdAt', 'desc'), limit(300));
    const u2 = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setOffline(snap.metadata.fromCache);
        setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })));
        setLoaded(true);
      },
      () => setError('k_loadFail')
    );
    // Dish costs (staff only), saved onto the receipt so the Sales tab's profit stays
    // correct even if costs change later.
    const u3 = onSnapshot(
      collection(db, 'restaurants', rid, 'costs'),
      (s) => setCosts(Object.fromEntries(s.docs.filter((d) => typeof d.data().cost === 'number').map((d) => [d.id, d.data().cost]))),
      () => {}
    );
    // Prices come from the menu, not from the customer's phone, so an edited order can't lower a bill.
    const u4 = onSnapshot(
      collection(db, 'restaurants', rid, 'menu'),
      (s) => setPrices(Object.fromEntries(s.docs.map((d) => [d.id, d.data().price]))),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [rid]);

  // Open bills: every order a table has sent since its last checkout.
  const byOldest = (a, b) => toMillis(a.createdAt) - toMillis(b.createdAt);
  const bills = {};
  for (const o of orders.filter((x) => OPEN_STATUSES.includes(x.status)).sort(byOldest)) {
    (bills[o.table] = bills[o.table] || []).push(o);
  }
  const openTables = Object.keys(bills).length;
  const readyTables = Object.values(bills).filter((list) => list.every((o) => o.status === 'served')).length;
  const tableCount = Math.max(restaurant?.tables || 0, ...Object.keys(bills).map(Number));

  async function checkout(n) {
    const list = bills[n] || [];
    if (!list.length || !prices) return;
    setBusy(true);
    setError('');
    const lines = billLines(list, prices);
    const { db, auth } = fb();
    const email = auth.currentUser?.email || '';
    const year = new Date().getFullYear();
    const counterRef = doc(db, 'restaurants', rid, 'counters', `receipts-${year}`);
    const rref = doc(collection(db, 'restaurants', rid, 'receipts'));
    const base = {
      table: n,
      items: lines.map((l) => (typeof costs[l.id] === 'number' ? { ...l, cost: costs[l.id] } : l)),
      total: billTotal(lines),
      orderIds: list.map((o) => o.id),
      restaurantName: restaurant?.nameEn || '',
      restaurantNameMy: restaurant?.nameMy || '',
      cashier: email,
      year,
    };
    try {
      // All in one step: take the next receipt number, save the receipt, mark the orders paid.
      // If another cashier checks out at the same moment, numbers still never repeat or skip.
      const number = await runTransaction(db, async (tx) => {
        const counter = await tx.get(counterRef);
        const orderSnaps = await Promise.all(list.map((o) => tx.get(doc(db, 'restaurants', rid, 'orders', o.id))));
        if (orderSnaps.some((s) => !s.exists() || !OPEN_STATUSES.includes(s.data().status))) {
          throw new Error('changed');
        }
        const next = (counter.exists() ? counter.data().last : 0) + 1;
        tx.set(counterRef, { last: next });
        tx.set(rref, { ...base, number: next, createdAt: serverTimestamp() });
        list.forEach((o) =>
          tx.update(doc(db, 'restaurants', rid, 'orders', o.id), { status: 'paid', updatedAt: serverTimestamp(), by: email })
        );
        return next;
      });
      setReceipt({ ...base, number, id: rref.id, createdAt: new Date() });
      setSelected(null);
      setConfirming(false);
    } catch (e) {
      setError(
        e?.message === 'changed'
          ? 'x_changed'
          : 'x_fail'
      );
    }
    setBusy(false);
  }

  const bill = selected !== null ? bills[selected] || [] : [];
  const lines = billLines(bill, prices);
  const corrected = billCorrected(bill, prices);
  const unserved = bill.filter((o) => o.status !== 'served').length;

  return (
    <>
      <main className="wide no-print">
        <header className="between">
          <div>
            <span className="label">{t('t_cashier')}</span>
            <h1 className="h1">{restaurant ? restaurant.nameEn : '…'}</h1>
          </div>
          <div className="head-stack">
          <LangSwitch />
          <div className="stats">
            <span>{t('x_openTables')} <b className="num">{openTables}</b></span>
            <span>{t('x_ready')} <b className="num">{readyTables}</b></span>
            <button className="btn ghost sm" onClick={() => signOut(fb().auth)}>{t('logOut')}</button>
          </div>
          <ScreenLinks staff={staff} here="cashier" onSoldOut={() => setSoldOut(true)} />
          </div>
        </header>
        {soldOut && <SoldOutPanel rid={rid} onClose={() => setSoldOut(false)} />}

        {offline && loaded && (
          <div className="notice">{t('x_offline')}</div>
        )}
        {error && <div className="notice">{t(error)}</div>}
        {!loaded && !error && <div className="notice info">{t('x_loading')}</div>}

        <div className="tables-view">
          <div className="table-grid">
            {Array.from({ length: tableCount }, (_, i) => i + 1).map((n) => {
              const list = bills[n];
              const amt = list ? billTotal(billLines(list, prices)) : 0;
              const waiting = list ? list.filter((o) => o.status !== 'served').length : 0;
              return (
                <button
                  key={n}
                  className={`table-tile ${list ? 'open' : ''} ${list && !waiting ? 'ready' : ''}`}
                  aria-pressed={selected === n}
                  onClick={() => {
                    if (!list) return;
                    setSelected(n);
                    setConfirming(false);
                  }}
                  disabled={!list}
                >
                  <span className="label">{t('table')}</span>
                  <b className="num">{n}</b>
                  {list ? (
                    <>
                      <span className="num">{ks(amt)}</span>
                      <span className="small muted">
                        {list.length > 1 ? t('x_orders', { n: list.length }) : t('x_order1')}
                        {' · '}
                        {waiting ? t('x_inKitchen', { n: waiting }) : t('x_allServed')}
                      </span>
                    </>
                  ) : (
                    <span className="small muted">{t('x_free')}</span>
                  )}
                </button>
              );
            })}
          </div>

          <section className="sheet bill-panel">
            {selected === null || !bill.length ? (
              <p className="muted">
                {openTables
                  ? t('x_pick')
                  : t('x_noBills')}
              </p>
            ) : (
              <>
                <div className="between">
                  <h2 className="h2">{t('x_billTitle', { n: selected })}</h2>
                  <span className="muted small">
                    {bill.length > 1 ? t('x_orders', { n: bill.length }) : t('x_order1')} · {t('x_since', { t: ago(bill[0].createdAt, t) })}
                  </span>
                </div>
                {lines.map((l) => (
                  <div key={`${l.id}@${l.price}`} className="line">
                    <span className="qx num">{l.qty}×</span>
                    <span>
                      {pick(lang, l.nameEn, l.nameMy)}{' '}
                      {l.nameMy && <span className={`muted small ${lang === 'my' ? '' : 'my'}`}>{lang === 'my' ? l.nameEn : l.nameMy}</span>}
                      <span className="muted small num"> · {ks(l.price)}</span>
                    </span>
                    <span className="num">{ks(l.qty * l.price)}</span>
                  </div>
                ))}
                {corrected && <div className="notice info">{t('x_priceFixed')}</div>}
                <div className="total">
                  <span>{t('total')}</span>
                  <span className="num">{ks(billTotal(lines))}</span>
                </div>
                <div className="small muted">
                  {bill.map((o) => (
                    <div key={o.id}>
                      {t('x_orderLine', { t: ago(o.createdAt, t) })} · {t(STATUS_LABEL[o.status])} · <span className="num">{ks(o.total)}</span>
                    </div>
                  ))}
                </div>
                {unserved > 0 && (
                  <div className="notice">
                    {t('x_unserved', { n: unserved })}
                  </div>
                )}
                {!confirming ? (
                  <button className="btn" onClick={() => setConfirming(true)}>{t('x_checkout')}</button>
                ) : (
                  <div className="row">
                    <button className="btn ghost grow" onClick={() => setConfirming(false)} disabled={busy}>{t('back')}</button>
                    <button className="btn jade grow" onClick={() => checkout(selected)} disabled={busy}>
                      {busy ? t('x_checkingOut') : t('x_confirm', { amount: ks(billTotal(lines)) })}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {receipt && <Receipt receipt={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}
