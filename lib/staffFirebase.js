'use client';

// Staff screens need logins; customer menus don't. Keeping Firebase's login library in this
// separate file means customers' phones never download it.
import { getAuth } from 'firebase/auth';
import { fb as base, isConfigured, createLogin } from './firebase';

export { isConfigured, createLogin };

export function fb() {
  const c = base();
  if (!c.auth) c.auth = getAuth(c.app);
  return c;
}
