// A table's bill: every order the table has sent since it was last checked out.
export const OPEN_STATUSES = ['new', 'preparing', 'served'];

// Merge the same dish across orders into one line (same dish + same price).
export function billLines(orders) {
  const lines = [];
  const byKey = new Map();
  for (const o of orders) {
    for (const i of o.items || []) {
      const key = `${i.id}@${i.price}`;
      let line = byKey.get(key);
      if (!line) {
        line = { id: i.id, nameEn: i.nameEn, nameMy: i.nameMy || '', price: i.price, qty: 0 };
        byKey.set(key, line);
        lines.push(line);
      }
      line.qty += i.qty;
    }
  }
  return lines;
}

export const billTotal = (lines) => lines.reduce((a, l) => a + l.qty * l.price, 0);

// Receipt numbers run per restaurant per year: 2026-000001, 2026-000002, …
export const receiptNo = (r) =>
  r.number ? `${r.year}-${String(r.number).padStart(6, '0')}` : `#${String(r.id || '').slice(0, 6).toUpperCase()}`;
