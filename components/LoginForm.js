'use client';

import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { fb } from '@/lib/firebase';

const MESSAGES = {
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/invalid-email': 'That email address is not valid.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No internet connection. Check the Wi-Fi and try again.',
};

export default function LoginForm({ title }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signInWithEmailAndPassword(fb().auth, email.trim(), password);
    } catch (err) {
      setError(MESSAGES[err.code] || 'Could not log in. Try again.');
    }
    setBusy(false);
  }

  return (
    <main className="wrap center">
      <form className="sheet" onSubmit={submit}>
        <span className="label">Staff login</span>
        <h1 className="h2">{title}</h1>
        <label className="field" htmlFor="email">
          Email
          <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field" htmlFor="password">
          Password
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <div className="notice">{error}</div>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <p className="muted small">Accounts are created by the owner in the Firebase console.</p>
      </form>
    </main>
  );
}
