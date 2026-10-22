'use client';

import { useEffect, useMemo, useState } from 'react';
import { Timestamp, collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { fb } from '@/lib/firebase';
import { ks, toMillis } from '@/lib/format';
import Receipt from '@/components/Receipt';

// Sales & profit, built from checkout receipts. Profit = price − cost for every dish whose
// cost is known (saved on the receipt at checkout, or the current cost in the menu).
const RANGES = [
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['month', 'This month'],
];

function startOf(range) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (range === '7d') d.setDate(d.getDate() - 6);
  if (range === '30d') d.setDate(d.getDate() - 29);
  if (range === 'month') d.setDate(1);
  return d;
}

const pct = (n) => `${Math.round(n * 100)}%`;
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export default function SalesDashboard({ rid, costs }) {
  const [range, setRange] = useState('today');
  const [receipts, setReceipts] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    setReceipts(null);
    setError('');
    const q = query(
      collection(fb().db, 'restaurants', rid, 'receipts'),
      where('createdAt', '>=', Timestamp.fromDate(startOf(range))),
      orderBy('createdAt', 'desc'),
      limit(2000)
    );
    return onSnapshot(
      q,
      (s) => setReceipts(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))),
      () => setError("Couldn't load sales. Check your connection and that this account is staff.")
    );
  }, [rid, range]);

  const stats = useMemo(() => {
    if (!receipts) return null;
    let sales = 0;
    let costedSales = 0;
    let cogs = 0;
    let uncostedQty = 0;
    const items = new Map();
    for (const r of receipts) {
      sales += r.total || 0;
      for (const l of r.items || []) {
        const cost = typeof l.cost === 'number' ? l.cost : costs[l.id];
        const lineSales = l.qty * l.price;
        let it = items.get(l.id);
        if (!it) {
          it = { id: l.id, nameEn: l.nameEn, nameMy: l.nameMy, qty: 0, sales: 0, profit: 0, costed: true };
          items.set(l.id, it);
        }
        it.qty += l.qty;
        it.sales += lineSales;
        if (typeof cost === 'number') {
          costedSales += lineSales;
          cogs += l.qty * cost;
          it.profit += l.qty * (l.price - cost);
        } else {
          uncostedQty += l.qty;
          it.costed = false;
        }
      }
    }

    // Chart buckets: hours for today, days otherwise.
    const buckets = [];
    if (range === 'today') {
      const hours = receipts.map((r) => new Date(toMillis(r.createdAt)).getHours());
      const from = Math.min(8, ...hours);
      const to = Math.max(20, ...hours, new Date().getHours());
      for (let h = from; h <= to; h++) buckets.push({ key: h, label: `${h}:00`, short: String(h), value: 0 });
      for (const r of receipts) {
        const b = buckets.find((x) => x.key === new Date(toMillis(r.createdAt)).getHours());
        if (b) b.value += r.total || 0;
      }
    } else {
      const d = startOf(range);
      const end = new Date();
      while (d <= end) {
        buckets.push({
          key: dayKey(d),
          label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
          short: String(d.getDate()),
          value: 0,
        });
        d.setDate(d.getDate() + 1);
      }
      for (const r of receipts) {
        const b = buckets.find((x) => x.key === dayKey(new Date(toMillis(r.createdAt))));
        if (b) b.value += r.total || 0;
      }
    }

    return {
      sales,
      profit: costedSales - cogs,
      margin: costedSales ? (costedSales - cogs) / costedSales : null,
      costedShare: sales ? costedSales / sales : 0,
      count: receipts.length,
      avg: receipts.length ? sales / receipts.length : 0,
      uncostedQty,
      top: [...items.values()].sort((a, b) => b.sales - a.sales).slice(0, 10),
      buckets,
    };
  }, [receipts, costs, range]);

  const max = stats ? Math.max(1, ...stats.buckets.map((b) => b.value)) : 1;
  const rangeLabel = RANGES.find(([k]) => k === range)[1].toLowerCase();

  return (
    <>
    <div className="dash no-print">
      <div className="between">
        <div className="seg" role="group" aria-label="Period">
          {RANGES.map(([k, l]) => (
            <button key={k} aria-pressed={range === k} onClick={() => setRange(k)}>
              {l}
            </button>
          ))}
        </div>
        <span className="muted small">From checkouts at the cashier. Updates live.</span>
      </div>

      {error && <div className="notice">{error}</div>}
      {!stats && !error && <div className="notice info">Loading sales…</div>}

      {stats && (
        <>
          <div className="kpis">
            <div className="kpi">
              <span className="label">Sales</span>
              <b className="num">{ks(stats.sales)}</b>
              <span className="muted small">{rangeLabel}</span>
            </div>
            <div className="kpi">
              <span className="label">Profit</span>
              <b className="num">{stats.margin === null ? '—' : ks(stats.profit)}</b>
              <span className="muted small">
                {stats.margin === null ? 'Add dish costs to see profit' : `${pct(stats.margin)} margin`}
              </span>
            </div>
            <div className="kpi">
              <span className="label">Bills paid</span>
              <b className="num">{stats.count}</b>
              <span className="muted small">tables checked out</span>
            </div>
            <div className="kpi">
              <span className="label">Average bill</span>
              <b className="num">{ks(Math.round(stats.avg))}</b>
              <span className="muted small">per table</span>
            </div>
          </div>

          {stats.uncostedQty > 0 && (
            <div className="notice">
              Profit leaves out {stats.uncostedQty} dish{stats.uncostedQty > 1 ? 'es' : ''} sold without a cost (
              {pct(1 - stats.costedShare)} of sales). Add a cost to each dish in the Menu tab to include them.
            </div>
          )}

          <section className="sheet">
            <div className="between">
              <h2 className="h2">{range === 'today' ? 'Sales by hour' : 'Sales by day'}</h2>
              <span className="muted small num">Highest: {ks(max === 1 && !stats.sales ? 0 : max)}</span>
            </div>
            {stats.count === 0 ? (
              <p className="muted">No checkouts {rangeLabel === 'today' ? 'yet today' : 'in this period'}.</p>
            ) : (
              <div className="bars-wrap">
                <div className="bars" style={{ '--n': stats.buckets.length }}>
                  {stats.buckets.map((b) => (
                    <div key={b.key} className="bar-col" title={`${b.label}: ${ks(b.value)}`}>
                      <div className="bar-track">
                        <div className={`bar ${b.value ? '' : 'zero'}`} style={{ height: `${(b.value / max) * 100}%` }} />
                      </div>
                      <span className="bar-label num">{b.short}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <div className="grid2" style={{ alignItems: 'start' }}>
            <section className="sheet">
              <h2 className="h2">Best sellers</h2>
              {stats.top.length === 0 ? (
                <p className="muted">Nothing sold in this period.</p>
              ) : (
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Dish</th>
                        <th className="r">Sold</th>
                        <th className="r">Sales</th>
                        <th className="r">Profit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.top.map((it) => (
                        <tr key={it.id}>
                          <td>
                            {it.nameEn} <span className="my muted small">{it.nameMy}</span>
                          </td>
                          <td className="r num">{it.qty}</td>
                          <td className="r num">{ks(it.sales)}</td>
                          <td className="r num">{it.costed ? ks(it.profit) : <span className="muted">no cost</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="sheet">
              <h2 className="h2">Receipts</h2>
              {receipts.length === 0 ? (
                <p className="muted">No receipts in this period.</p>
              ) : (
                <div className="receipt-list">
                  {receipts.slice(0, 50).map((r) => {
                    const d = new Date(toMillis(r.createdAt));
                    return (
                      <button key={r.id} className="receipt-row" onClick={() => setOpen({ ...r, createdAt: d })}>
                        <span className="num">#{r.id.slice(0, 6).toUpperCase()}</span>
                        <span className="muted small">
                          Table {r.table} ·{' '}
                          {d.toLocaleString('en-GB', range === 'today'
                            ? { hour: '2-digit', minute: '2-digit' }
                            : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <b className="num">{ks(r.total)}</b>
                      </button>
                    );
                  })}
                  {receipts.length > 50 && <p className="muted small">Showing the latest 50 of {receipts.length}.</p>}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
    {open && <Receipt receipt={open} onClose={() => setOpen(null)} />}
    </>
  );
}
