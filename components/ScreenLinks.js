'use client';

import { useT } from '@/lib/i18n';
import { can, isAdminRole } from '@/lib/roles';

// Links to the other screens this account may use, and the Sold out list.
export default function ScreenLinks({ staff, here, onSoldOut }) {
  const { t } = useT();
  const links = [
    here !== 'kitchen' && can(staff, 'kitchen') && ['/kitchen', 'Kitchen screen'],
    here !== 'cashier' && can(staff, 'cashier') && ['/cashier', 'Cashier'],
    isAdminRole(staff.role) && ['/admin', 'Menu & settings'],
  ].filter(Boolean);
  if (!links.length && !can(staff, 'soldout')) return null;
  return (
    <div className="row">
      {can(staff, 'soldout') && (
        <button className="btn ghost sm" onClick={onSoldOut}>{t('so_button')}</button>
      )}
      {links.map(([href, label]) => (
        <a key={href} className="btn ghost sm" href={href}>{label}</a>
      ))}
    </div>
  );
}
