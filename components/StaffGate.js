'use client';

import { signOut } from 'firebase/auth';
import { fb, isConfigured } from '@/lib/firebase';
import { useStaff } from '@/lib/useStaff';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';

// Shows the login form until a staff member linked to a restaurant is signed in,
// then renders children(restaurantId).
export default function StaffGate({ title, children }) {
  const staff = useStaff();
  if (!isConfigured) return <NotConfigured />;
  if (staff.loading) return <main className="wrap center"><p className="muted">Loading…</p></main>;
  if (!staff.user) return <LoginForm title={title} />;
  if (!staff.restaurantId) {
    return (
      <main className="wrap center">
        <div className="sheet">
          <h1 className="h2">No restaurant linked to this account</h1>
          <p>Set up your restaurant first on the <a href="/admin">Menu &amp; settings</a> page.</p>
          <button className="btn ghost" onClick={() => signOut(fb().auth)}>Log out</button>
        </div>
      </main>
    );
  }
  return children(staff.restaurantId);
}
