'use client';

import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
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
  let db;
  try {
    // Offline cache: the kitchen keeps showing orders and customers' orders queue
    // if the internet drops for a moment.
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    db = getFirestore(app);
  }
  cached = { app, db, auth: getAuth(app) };
  return cached;
}
