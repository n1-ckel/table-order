'use client';

import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { fb } from '@/lib/firebase';
import { ks } from '@/lib/format';
import { pick, useT } from '@/lib/i18n';

// Pop-up list of dishes where staff with the "sold out" permission can mark a dish sold out
// or back in stock. Nothing else about the menu can be changed here.
export default function SoldOutPanel({ rid, onClose }) {
  const { lang, t } = useT();
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState('');

  useEffect(
    () =>
      onSnapshot(collection(fb().db, 'restaurants', rid, 'menu'), (s) =>
        setMenu(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)))
      ),
    [rid]
  );

  async function toggle(m) {
    setError('');
    try {
      await updateDoc(doc(fb().db, 'restaurants', rid, 'menu', m.id), { available: m.available === false });
    } catch {
      setError(t('a_saveFail'));
    }
  }

  return (
    <div className="receipt-overlay" role="dialog" aria-label={t('so_title')} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet panel">
        <div className="between">
          <h2 className="h2">{t('so_title')}</h2>
          <button className="btn ghost sm" onClick={onClose}>{t('r_done')}</button>
        </div>
        <p className="muted small">{t('so_desc')}</p>
        {error && <div className="notice">{error}</div>}
        <div className="panel-list">
          {!menu && <p className="muted">{t('loading')}</p>}
          {menu?.map((m) => (
            <div key={m.id} className={`menu-row ${m.available === false ? 'off' : ''}`}>
              <div style={{ minWidth: 0 }}>
                <b>{pick(lang, m.nameEn, m.nameMy)}</b>
                <div className="muted small num">
                  {ks(m.price)}
                  {m.available === false ? ` · ${t('a_soldOut')}` : ''}
                </div>
              </div>
              <button className={`btn sm ${m.available === false ? 'jade' : 'ghost'}`} onClick={() => toggle(m)}>
                {m.available === false ? t('a_backInStock') : t('a_soldOut')}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
