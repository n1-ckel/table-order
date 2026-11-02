// A table's bill: every order the table has sent since it was last checked out.
export const OPEN_STATUSES = ['new', 'preparing', 'served'];

// Merge the same dish across orders into one line (same dish + same price).
// `prices` ({ dishId: current menu price }) is optional. When given, the menu price wins over
// the price inside the order, because the order comes from the customer's phone and could have
// been edited. Items with a nonsense quantity are left out.
export function billLines(orders, prices) {
  const lines = [];
  const byKey = new Map();
  for (const o of orders) {
    for (const i of o.items || []) {
      if (!Number.isInteger(i.qty) || i.qty < 1 || i.qty > 99) continue;
      const menuPrice = prices ? prices[i.id] : undefined;
      const price = typeof menuPrice === 'number' ? menuPrice : i.price;
      if (typeof price !== 'number' || price < 0) continue;
      const key = `${i.id}@${price}`;
      let line = byKey.get(key);
      if (!line) {
        line = { id: i.id, nameEn: i.nameEn, nameMy: i.nameMy || '', price, qty: 0 };
        byKey.set(key, line);
        lines.push(line);
      }
      line.qty += i.qty;
    }
  }
  return lines;
}

// True when an order's own price differs from the menu (or the dish isn't on the menu).
export const billCorrected = (orders, prices) =>
  Boolean(prices) &&
  orders.some((o) => (o.items || []).some((i) => typeof prices[i.id] !== 'number' || prices[i.id] !== i.price));

export const billTotal = (lines) => lines.reduce((a, l) => a + l.qty * l.price, 0);

// Receipt numbers run per restaurant per year: 2026-000001, 2026-000002, …
export const receiptNo = (r) =>
  r.number ? `${r.year}-${String(r.number).padStart(6, '0')}` : `#${String(r.id || '').slice(0, 6).toUpperCase()}`;
