'use client';

import { useEffect, useMemo, useState } from 'react';
import { Timestamp, collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { fb } from '@/lib/firebase';
import { ks, toMillis } from '@/lib/format';
import { receiptNo } from '@/lib/bill';
import Receipt from '@/components/Receipt';

// Sales & profit, built from checkout receipts. Profit = price − cost for every dish whose
// cost is known (saved on the receipt at checkout, or the current cost in the menu).

const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoMonth = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const pct = (n) => `${Math.round(n * 100)}%`;
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// Turn the chosen period into [start, end) dates, a label, and whether to chart by hour.
function bounds(period) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const plusDays = (d, n) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  };
  const fmtDay = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  switch (period.kind) {
    case 'today':
      return { start: today, end: plusDays(today, 1), label: 'Today', hourly: true, file: isoDay(today) };
    case '7d':
      return { start: plusDays(today, -6), end: plusDays(today, 1), label: 'Last 7 days', hourly: false, file: `last7-${isoDay(today)}` };
    case '30d':
      return { start: plusDays(today, -29), end: plusDays(today, 1), label: 'Last 30 days', hourly: false, file: `last30-${isoDay(today)}` };
    case 'day': {
      const [y, m, d] = period.value.split('-').map(Number);
      const s = new Date(y, m - 1, d);
      return { start: s, end: plusDays(s, 1), label: fmtDay(s), hourly: true, file: period.value };
    }
    case 'month':
    default: {
      const [y, m] = (period.value || isoMonth(today)).split('-').map(Number);
      const s = new Date(y, m - 1, 1);
      return {
        start: s,
        end: new Date(y, m, 1),
        label: s.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
        hourly: false,
        file: isoMonth(s),
      };
    }
  }
}

// Excel opens UTF-8 CSV correctly (Burmese included) when the file starts with a BOM.
function downloadCsv(name, rows) {
  const cell = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const lineCost = (l, costs) => (typeof l.cost === 'number' ? l.cost : costs[l.id]);

export default function SalesDashboard({ rid, costs, menu = [] }) {
  const [period, setPeriod] = useState({ kind: 'today' });
  const [receipts, setReceipts] = useState(null);
  const [cancelled, setCancelled] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(50);

  const b = useMemo(() => bounds(period), [period]);

  useEffect(() => {
    setReceipts(null);
    setCancelled(null);
    setError('');
    setShown(50);
    const { db } = fb();
    const range = (field) => [
      where(field, '>=', Timestamp.fromDate(b.start)),
      where(field, '<', Timestamp.fromDate(b.end)),
      orderBy(field, 'desc'),
    ];
    const u1 = onSnapshot(
      query(collection(db, 'restaurants', rid, 'receipts'), ...range('createdAt'), limit(5000)),
      (s) => setReceipts(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))),
      () => setError("Couldn't load sales. Check your connection and that this account is staff.")
    );
    // Orders changed in the period; the cancelled ones form the cancellation log.
    const u2 = onSnapshot(
      query(collection(db, 'restaurants', rid, 'orders'), ...range('updatedAt'), limit(5000)),
      (s) =>
        setCancelled(
          s.docs
            .map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
            .filter((o) => o.status === 'cancelled')
        ),
      () => setCancelled([])
    );
    return () => {
      u1();
      u2();
    };
  }, [rid, b]);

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
        const cost = lineCost(l, costs);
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

    // Chart buckets: hours for a single day, days otherwise.
    const buckets = [];
    if (b.hourly) {
      const hours = receipts.map((r) => new Date(toMillis(r.createdAt)).getHours());
      const from = Math.min(8, ...hours);
      const to = Math.max(20, ...hours);
      for (let h = from; h <= to; h++) buckets.push({ key: h, label: `${h}:00`, short: String(h), value: 0 });
      for (const r of receipts) {
        const bk = buckets.find((x) => x.key === new Date(toMillis(r.createdAt)).getHours());
        if (bk) bk.value += r.total || 0;
      }
    } else {
      const d = new Date(b.start);
      const last = new Date(Math.min(b.end.getTime(), Date.now() + 1));
      while (d < last) {
        buckets.push({
          key: dayKey(d),
          label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
          short: String(d.getDate()),
          value: 0,
        });
        d.setDate(d.getDate() + 1);
      }
      for (const r of receipts) {
        const bk = buckets.find((x) => x.key === dayKey(new Date(toMillis(r.createdAt))));
        if (bk) bk.value += r.total || 0;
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
      // Every dish, most ordered first (ties: higher sales first). Dishes on the menu that
      // weren't ordered in this period come last with 0, so slow sellers are visible too.
      ranking: [
        ...items.values(),
        ...menu.filter((m) => !items.has(m.id)).map((m) => ({ id: m.id, nameEn: m.nameEn, nameMy: m.nameMy, qty: 0, sales: 0 })),
      ].sort((a, c) => c.qty - a.qty || c.sales - a.sales),
      buckets,
    };
  }, [receipts, costs, b, menu]);

  // Best sellers category filter: categories in menu order; a dish no longer on the menu
  // counts as "Other". Ranks restart at #1 within the chosen category.
  const [bestCat, setBestCat] = useState('');
  const catOf = useMemo(() => Object.fromEntries(menu.map((m) => [m.id, m.category || 'Menu'])), [menu]);
  const categories = useMemo(() => {
    const list = [];
    for (const m of [...menu].sort((a, c) => (a.sort ?? 0) - (c.sort ?? 0))) {
      const c = m.category || 'Menu';
      if (!list.includes(c)) list.push(c);
    }
    if (stats?.ranking.some((it) => !catOf[it.id])) list.push('Other');
    return list;
  }, [menu, stats, catOf]);
  const ranking = useMemo(
    () => (stats ? stats.ranking.filter((it) => !bestCat || (catOf[it.id] || 'Other') === bestCat) : []),
    [stats, bestCat, catOf]
  );

  // Receipt list: search by receipt number or table.
  const filtered = useMemo(() => {
    if (!receipts) return [];
    const q = search.trim().toLowerCase().replace(/^table\s*/, '');
    if (!q) return receipts;
    return receipts.filter((r) => receiptNo(r).toLowerCase().includes(q) || String(r.table) === q);
  }, [receipts, search]);

  const when = (ts, withDate = !b.hourly) =>
    new Date(toMillis(ts)).toLocaleString('en-GB', withDate
      ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
      : { hour: '2-digit', minute: '2-digit' });

  const date = (ts) => isoDay(new Date(toMillis(ts)));
  const time = (ts) => {
    const d = new Date(toMillis(ts));
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  function exportReceipts() {
    const rows = [['Receipt no', 'Date', 'Time', 'Table', 'Dishes', 'Total (Ks)', 'Checked out by']];
    for (const r of [...receipts].reverse()) {
      const qty = (r.items || []).reduce((a, l) => a + l.qty, 0);
      rows.push([receiptNo(r), date(r.createdAt), time(r.createdAt), r.table, qty, r.total, r.cashier || '']);
    }
    downloadCsv(`receipts-${b.file}.csv`, rows);
  }

  function exportItems() {
    const rows = [['Receipt no', 'Date', 'Time', 'Table', 'Dish', 'Dish (Burmese)', 'Qty', 'Unit price (Ks)', 'Line total (Ks)']];
    for (const r of [...receipts].reverse()) {
      for (const l of r.items || []) {
        rows.push([receiptNo(r), date(r.createdAt), time(r.createdAt), r.table, l.nameEn, l.nameMy || '', l.qty, l.price, l.qty * l.price]);
      }
    }
    downloadCsv(`sold-dishes-${b.file}.csv`, rows);
  }

  function exportCancelled() {
    const rows = [['Ordered (date)', 'Ordered (time)', 'Cancelled (date)', 'Cancelled (time)', 'Table', 'Dishes', 'Value (Ks)', 'Cancelled by']];
    for (const o of [...cancelled].reverse()) {
      const dishes = (o.items || []).map((i) => `${i.qty}x ${i.nameEn}`).join('; ');
      rows.push([date(o.createdAt), time(o.createdAt), date(o.updatedAt), time(o.updatedAt), o.table, dishes, o.total, o.by || '']);
    }
    downloadCsv(`cancelled-orders-${b.file}.csv`, rows);
  }

  const max = stats ? Math.max(1, ...stats.buckets.map((x) => x.value)) : 1;
  const cancelledValue = (cancelled || []).reduce((a, o) => a + (o.total || 0), 0);

  return (
    <>
      <div className="dash no-print">
        <div className="period-bar">
          <div className="seg" role="group" aria-label="Quick periods">
            {[['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days']].map(([k, l]) => (
              <button key={k} aria-pressed={period.kind === k} onClick={() => setPeriod({ kind: k })}>
                {l}
              </button>
            ))}
          </div>
          <label className="pick" htmlFor="pick-day">
            <span className={period.kind === 'day' ? 'on' : ''}>Day</span>
            <input
              id="pick-day"
              type="date"
              max={isoDay(new Date())}
              value={period.kind === 'day' ? period.value : ''}
              // Clear (empty value) goes back to Today
              onChange={(e) => setPeriod(e.target.value ? { kind: 'day', value: e.target.value } : { kind: 'today' })}
            />
          </label>
          <label className="pick" htmlFor="pick-month">
            <span className={period.kind === 'month' ? 'on' : ''}>Month</span>
            <input
              id="pick-month"
              type="month"
              max={isoMonth(new Date())}
              value={period.kind === 'month' ? period.value : ''}
              // Clear (empty value) goes back to Today
              onChange={(e) => setPeriod(e.target.value ? { kind: 'month', value: e.target.value } : { kind: 'today' })}
            />
          </label>
        </div>

        <div className="between">
          <h2 className="h2">{b.label}</h2>
          <div className="row">
            <span className="muted small">Download for Excel:</span>
            <button className="btn ghost sm" onClick={exportReceipts} disabled={!receipts?.length}>Receipts</button>
            <button className="btn ghost sm" onClick={exportItems} disabled={!receipts?.length}>Sold dishes</button>
            <button className="btn ghost sm" onClick={exportCancelled} disabled={!cancelled?.length}>Cancelled orders</button>
          </div>
        </div>

        {error && <div className="notice">{error}</div>}
        {!stats && !error && <div className="notice info">Loading sales…</div>}

        {stats && (
          <>
            <div className="kpis">
              <div className="kpi">
                <span className="label">Sales</span>
                <b className="num">{ks(stats.sales)}</b>
                <span className="muted small">{b.label}</span>
              </div>
              <div className="kpi">
                <span className="label">Bills paid</span>
                <b className="num">{stats.count}</b>
                <span className="muted small">avg {ks(Math.round(stats.avg))}</span>
              </div>
              <div className="kpi">
                <span className="label">Cancelled</span>
                <b className="num">{cancelled ? cancelled.length : '…'}</b>
                <span className="muted small">{cancelled ? `worth ${ks(cancelledValue)}` : 'loading'}</span>
              </div>
            </div>


            <section className="sheet">
              <div className="between">
                <h2 className="h2">{b.hourly ? 'Sales by hour' : 'Sales by day'}</h2>
                <span className="muted small num">Highest: {ks(stats.sales ? max : 0)}</span>
              </div>
              {stats.count === 0 ? (
                <p className="muted">No checkouts in this period.</p>
              ) : (
                <div className="bars-wrap">
                  <div className="bars" style={{ '--n': stats.buckets.length }}>
                    {stats.buckets.map((x) => (
                      <div key={x.key} className="bar-col" title={`${x.label}: ${ks(x.value)}`}>
                        <div className="bar-track">
                          <div className={`bar ${x.value ? '' : 'zero'}`} style={{ height: `${(x.value / max) * 100}%` }} />
                        </div>
                        <span className="bar-label num">{x.short}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <div className="grid2" style={{ alignItems: 'start' }}>
              <section className="sheet">
                <div className="between">
                  <h2 className="h2">Best sellers</h2>
                  {categories.length > 1 && (
                    <select
                      id="best-category"
                      className="search"
                      aria-label="Show category"
                      value={bestCat}
                      onChange={(e) => setBestCat(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {stats.count === 0 ? (
                  <p className="muted">Nothing sold in this period.</p>
                ) : (
                  <div className="tbl-wrap scroll-box">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th className="r">#</th>
                          <th>Dish</th>
                          <th className="r">Sold</th>
                          <th className="r">Sales</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ranking.length === 0 && (
                          <tr>
                            <td colSpan={4} className="muted">No dishes in this category.</td>
                          </tr>
                        )}
                        {ranking.map((it, i) => (
                          <tr key={it.id} className={it.qty ? '' : 'unsold'}>
                            <td className="r num muted">{i + 1}</td>
                            <td>
                              {it.nameEn} <span className="my muted small">{it.nameMy}</span>
                            </td>
                            <td className="r num">{it.qty}</td>
                            <td className="r num">{ks(it.sales)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="sheet">
                <div className="between">
                  <h2 className="h2">Receipts ({receipts.length})</h2>
                  <input
                    id="receipt-search"
                    className="search"
                    type="search"
                    placeholder="Receipt no. or table"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setShown(50);
                    }}
                  />
                </div>
                {filtered.length === 0 ? (
                  <p className="muted">{receipts.length ? 'No receipts match.' : 'No receipts in this period.'}</p>
                ) : (
                  <div
                    className="receipt-list scroll-box"
                    // Load 50 more as the list is scrolled near its end
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      if (el.scrollTop + el.clientHeight > el.scrollHeight - 80 && shown < filtered.length) {
                        setShown((n) => n + 50);
                      }
                    }}
                  >
                    {filtered.slice(0, shown).map((r) => (
                      <button
                        key={r.id}
                        className="receipt-row"
                        onClick={() => setOpen({ ...r, createdAt: new Date(toMillis(r.createdAt)) })}
                      >
                        <span className="num">{receiptNo(r)}</span>
                        <span className="muted small">
                          Table {r.table} · {when(r.createdAt)}
                          {r.cashier ? ` · ${r.cashier}` : ''}
                        </span>
                        <b className="num">{ks(r.total)}</b>
                      </button>
                    ))}
                    {filtered.length > shown && <p className="muted small" style={{ padding: '10px 4px' }}>Loading more…</p>}
                  </div>
                )}
              </section>
            </div>

            <section className="sheet">
              <h2 className="h2">Cancelled orders ({cancelled ? cancelled.length : '…'})</h2>
              {!cancelled ? (
                <p className="muted">Loading…</p>
              ) : cancelled.length === 0 ? (
                <p className="muted">No cancelled orders in this period.</p>
              ) : (
                <div className="tbl-wrap scroll-box">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Cancelled</th>
                        <th>Table</th>
                        <th>Dishes</th>
                        <th className="r">Value</th>
                        <th>By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cancelled.map((o) => (
                        <tr key={o.id}>
                          <td className="num" style={{ whiteSpace: 'nowrap' }}>{when(o.updatedAt)}</td>
                          <td className="num">{o.table}</td>
                          <td>{(o.items || []).map((i) => `${i.qty}× ${i.nameEn}`).join(', ')}</td>
                          <td className="r num">{ks(o.total)}</td>
                          <td className="muted small">{o.by || 'not recorded'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
      {open && <Receipt receipt={open} onClose={() => setOpen(null)} />}
    </>
  );
}
