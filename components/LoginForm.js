'use client';

import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { fb } from '@/lib/staffFirebase';
import { LangSwitch, useT } from '@/lib/i18n';

const MESSAGES = {
  'auth/invalid-credential': 's_errCred',
  'auth/invalid-email': 's_errEmail',
  'auth/too-many-requests': 's_errTooMany',
  'auth/network-request-failed': 's_errNet',
};

export default function LoginForm({ title }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { t } = useT();

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signInWithEmailAndPassword(fb().auth, email.trim(), password);
    } catch (err) {
      setError(MESSAGES[err.code] || 's_errLogin');
    }
    setBusy(false);
  }

  return (
    <main className="wrap center">
      <form className="sheet" onSubmit={submit}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="label">{t('s_staffLogin')}</span>
          <LangSwitch />
        </div>
        <h1 className="h2">{t(title)}</h1>
        <label className="field" htmlFor="email">
          {t('s_email')}
          <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <div className="field">
          <label htmlFor="password">{t('s_password')}</label>
          <div className="pw">
            <input id="password" type={showPw ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="pw-eye" onClick={() => setShowPw((s) => !s)}
              aria-label={t(showPw ? 's_hidePw' : 's_showPw')} aria-pressed={showPw} title={t(showPw ? 's_hidePw' : 's_showPw')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {showPw && <path d="M3 3l18 18" />}
              </svg>
            </button>
          </div>
        </div>
        {error && <div className="notice">{t(error)}</div>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? t('s_loggingIn') : t('s_logIn')}
        </button>
        <p className="muted small">{t('s_accountsNote')}</p>
      </form>
    </main>
  );
}
