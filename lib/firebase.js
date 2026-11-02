'use client';

import { initializeApp, getApps } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isConfigured = Boolean(config.apiKey && config.projectId);

let cached = null;

// Call only from the browser (inside useEffect or event handlers).
export function fb() {
  if (!isConfigured) throw new Error('Firebase is not configured. See README step 3.');
  if (cached) return cached;
  const app = getApps()[0] || initializeApp(config);
  // Bot protection (Firebase App Check). Off until NEXT_PUBLIC_APPCHECK_SITE_KEY is set; see SECURITY.md.
  // The check on the next line is replaced at build time, so without a key none of this code ships.
  if (process.env.NEXT_PUBLIC_APPCHECK_SITE_KEY) {
    try {
      const { initializeAppCheck, ReCaptchaV3Provider } = require('firebase/app-check');
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(process.env.NEXT_PUBLIC_APPCHECK_SITE_KEY),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {}
  }
  let db;
  try {
    // Staff screens keep an offline copy on the device, so the kitchen keeps showing orders
    // if the internet drops. Customer menus skip it: setting up that on-device database is
    // the slowest part of opening the page on a cheap phone, and a customer only needs the
    // menu once. (Orders sent while offline still wait in memory and go out when back online.)
    const customer = typeof window !== 'undefined' && window.location.pathname.startsWith('/r/');
    db = initializeFirestore(app, {
      localCache: customer
        ? memoryLocalCache()
        : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    db = getFirestore(app);
  }
  cached = { app, db };
  return cached;
}

// Creates a staff login (email + password) without signing the admin out: the new account
// is created through a second, separate Firebase app instance. Returns the new user's uid.
// If the email already has a login (for example a removed staff member being added back),
// the password given must be that login's password.
export async function createLogin(email, password) {
  const { initializeApp: init, getApps: apps } = await import('firebase/app');
  const { getAuth: auth2, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, inMemoryPersistence, setPersistence } =
    await import('firebase/auth');
  const app = apps().find((a) => a.name === 'staff-creator') || init(config, 'staff-creator');
  const a = auth2(app);
  await setPersistence(a, inMemoryPersistence);
  let cred;
  try {
    cred = await createUserWithEmailAndPassword(a, email, password);
  } catch (e) {
    if (e.code !== 'auth/email-already-in-use') throw e;
    cred = await signInWithEmailAndPassword(a, email, password).catch(() => {
      throw Object.assign(new Error('exists'), { code: 'exists' });
    });
  }
  const uid = cred.user.uid;
  await signOut(a);
  return uid;
}
