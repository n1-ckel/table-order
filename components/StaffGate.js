'use client';

import { signOut } from 'firebase/auth';
import { fb, isConfigured } from '@/lib/firebase';
import { useStaff } from '@/lib/useStaff';
import { useT } from '@/lib/i18n';
import { can } from '@/lib/roles';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';

// Shown when an account opens a screen its role doesn't allow.
export function NoAccess({ staff }) {
  const { t } = useT();
  const links = [
    can(staff, 'kitchen') && ['/kitchen', 'Kitchen screen'],
    can(staff, 'cashier') && ['/cashier', 'Cashier'],
  ].filter(Boolean);
  return (
    <main className="wrap center">
      <div className="sheet">
        <h1 className="h2">{t('s_noAccess')}</h1>
        <p className="muted">{links.length ? t('s_noAccessDesc') : t('s_noRole')}</p>
        <div className="row">
          {links.map(([href, label]) => (
            <a key={href} className="btn" href={href}>{label}</a>
          ))}
          <button className="btn ghost" onClick={() => signOut(fb().auth)}>Log out</button>
        </div>
      </div>
    </main>
  );
}

export default function StaffGate({ title, need, children }) {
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
  if (need && !can(staff, need)) return <NoAccess staff={staff} />;
  return children(staff.restaurantId, staff);
}
