'use client';

import { ks } from '@/lib/format';
import { receiptNo } from '@/lib/bill';
import { locale, pick, useT } from '@/lib/i18n';

// On-screen receipt with Print. When printing, only the receipt is printed (80 mm wide).
export default function Receipt({ receipt, onClose }) {
  const { lang, t } = useT();
  const d = receipt.createdAt instanceof Date ? receipt.createdAt : new Date();
  const when = d.toLocaleString(locale(lang), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="receipt-overlay" role="dialog" aria-label={`Receipt for table ${receipt.table}`}>
      <div className="receipt-wrap">
        <div className="receipt">
          <div className="r-center">
            <b className="r-name">{pick(lang, receipt.restaurantName, receipt.restaurantNameMy)}</b>
            {receipt.restaurantNameMy && <div className={lang === 'my' ? '' : 'my'}>{lang === 'my' ? receipt.restaurantName : receipt.restaurantNameMy}</div>}
          </div>
          <div className="r-rule" />
          <div className="r-row"><span>{t('r_receipt')}</span><span>{receiptNo(receipt)}</span></div>
          <div className="r-row"><span>{t('table')}</span><span>{receipt.table}</span></div>
          <div className="r-row"><span>{t('r_date')}</span><span>{when}</span></div>
          <div className="r-rule" />
          {receipt.items.map((l) => (
            <div key={`${l.id}@${l.price}`} className="r-item">
              <div className="r-row">
                <span>{l.qty} × {pick(lang, l.nameEn, l.nameMy)}</span>
                <span>{ks(l.qty * l.price)}</span>
              </div>
              {l.nameMy && <div className={`r-sub ${lang === 'my' ? '' : 'my'}`}>{lang === 'my' ? l.nameEn : l.nameMy}</div>}
              {l.qty > 1 && <div className="r-sub">@ {ks(l.price)}</div>}
            </div>
          ))}
          <div className="r-rule" />
          <div className="r-row r-total"><span>{t('r_total')}</span><span>{ks(receipt.total)}</span></div>
          <div className="r-row"><span>{t('r_status')}</span><span>{t('r_paid')}</span></div>
          <div className="r-rule" />
          <div className="r-center r-sub">Thank you! · ကျေးဇူးတင်ပါသည်</div>
        </div>
        <div className="row no-print">
          <button className="btn ghost grow" onClick={onClose}>{t('r_done')}</button>
          <button className="btn grow" onClick={() => window.print()}>{t('r_print')}</button>
        </div>
      </div>
    </div>
  );
}
