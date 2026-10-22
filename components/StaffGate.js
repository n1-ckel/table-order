'use client';

import { signOut } from 'firebase/auth';
import { fb, isConfigured } from '@/lib/firebase';
import { useStaff } from '@/lib/useStaff';
import { useT } from '@/lib/i18n';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';

// Shows the login form until a staff member linked to a restaurant is signed in,
// then renders children(restaurantId).
export default function StaffGate({ title, children }) {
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
  return children(staff.restaurantId);
}
