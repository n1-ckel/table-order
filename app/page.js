export default function Home() {
  return (
    <main className="wrap center">
      <div className="sheet">
        <span className="label">QR table ordering</span>
        <h1 className="h1">Table Order</h1>
        <p className="muted">
          Customers scan the code on their table to order. Staff use the links below.
        </p>
        <div className="row">
          <a className="btn" href="/kitchen">Kitchen screen</a>
          <a className="btn" href="/cashier">Cashier</a>
          <a className="btn ghost" href="/admin">Menu &amp; settings</a>
        </div>
      </div>
    </main>
  );
}
