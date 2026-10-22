export default function NotConfigured() {
  return (
    <main className="wrap center">
      <div className="sheet">
        <h1 className="h2">Firebase isn&apos;t connected yet</h1>
        <p>
          Add your Firebase keys to <code>.env.local</code> (on your computer) or to the Environment Variables
          in Vercel, then restart or redeploy. See step 3 of the README.
        </p>
      </div>
    </main>
  );
}
