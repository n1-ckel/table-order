'use client';

import { LangSwitch, useT } from '@/lib/i18n';

export default function Home() {
  const { t } = useT();
  return (
    <main className="wrap center">
      <div className="sheet">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="label">{t('h_tagline')}</span>
          <LangSwitch />
        </div>
        <h1 className="h1">Table Order</h1>
        <p className="muted">{t('h_desc')}</p>
        <div className="row">
          <a className="btn" href="/kitchen">{t('t_kitchen')}</a>
          <a className="btn" href="/cashier">{t('t_cashier')}</a>
          <a className="btn ghost" href="/admin">{t('t_admin')}</a>
        </div>
      </div>
    </main>
  );
}
