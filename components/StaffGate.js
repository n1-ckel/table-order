'use client';

import { signOut } from 'firebase/auth';
import { fb, isConfigured } from '@/lib/firebase';
import { useStaff } from '@/lib/useStaff';
import { useT } from '@/lib/i18n';
import { canUse, homeOf } from '@/lib/roles';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';

// Shown when a kitchen or cashier account opens a screen it isn't allowed to use.
export function NoAccess({ role }) {
  const { t } = useT();
  return (
    <main className="wrap center">
      <div className="sheet">
        <h1 className="h2">{t('s_noAccess')}</h1>
        <p className="muted">{t(role === 'kitchen' ? 's_onlyKitchen' : 's_onlyCashier')}</p>
        <div className="row">
          <a className="btn" href={homeOf(role)}>{role === 'kitchen' ? 'Kitchen screen' : 'Cashier'}</a>
          <button className="btn ghost" onClick={() => signOut(fb().auth)}>Log out</button>
        </div>
      </div>
    </main>
  );
}

// Shows the login form until a staff member linked to a restaurant is signed in, checks the
// account's role may use this screen, then renders children(restaurantId, role).
export default function StaffGate({ title, screen, children }) {
  const staff = useStaff();
  const { t } = useT();
  if (!isConfigured) return <NotConfigured />;
  if (staff.loading) return <main className="wrap center"><p className="muted">{t('loading')}</p></main>;
  if (!staff.user) return <LoginForm title={title} />;
  if (!staff.restaurantId) {
    return (
      <main className="wrap center">
        <div className="sheet">
          <h1 className="h2">{t('s_noRestaurant')}</h1>
          <p>
            {t('s_noRestaurantDesc').split('{link}')[0]}
            <a href="/admin">{t('t_admin')}</a>
            {t('s_noRestaurantDesc').split('{link}')[1]}
          </p>
          <button className="btn ghost" onClick={() => signOut(fb().auth)}>{t('logOut')}</button>
        </div>
      </main>
    );
  }
  if (screen && !canUse(staff.role, screen)) return <NoAccess role={staff.role} />;
  return children(staff.restaurantId, staff.role);
}
