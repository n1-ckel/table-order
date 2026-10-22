'use client';

import { ks } from '@/lib/format';
import { receiptNo } from '@/lib/bill';

// On-screen receipt with Print. When printing, only the receipt is printed (80 mm wide).
export default function Receipt({ receipt, onClose }) {
  const d = receipt.createdAt instanceof Date ? receipt.createdAt : new Date();
  const when = d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="receipt-overlay" role="dialog" aria-label={`Receipt for table ${receipt.table}`}>
      <div className="receipt-wrap">
        <div className="receipt">
          <div className="r-center">
            <b className="r-name">{receipt.restaurantName}</b>
            {receipt.restaurantNameMy && <div className="my">{receipt.restaurantNameMy}</div>}
          </div>
          <div className="r-rule" />
          <div className="r-row"><span>Receipt</span><span>{receiptNo(receipt)}</span></div>
          <div className="r-row"><span>Table</span><span>{receipt.table}</span></div>
          <div className="r-row"><span>Date</span><span>{when}</span></div>
          <div className="r-rule" />
          {receipt.items.map((l) => (
            <div key={`${l.id}@${l.price}`} className="r-item">
              <div className="r-row">
                <span>{l.qty} × {l.nameEn}</span>
                <span>{ks(l.qty * l.price)}</span>
              </div>
              {l.nameMy && <div className="my r-sub">{l.nameMy}</div>}
              {l.qty > 1 && <div className="r-sub">@ {ks(l.price)}</div>}
            </div>
          ))}
          <div className="r-rule" />
          <div className="r-row r-total"><span>TOTAL</span><span>{ks(receipt.total)}</span></div>
          <div className="r-row"><span>Status</span><span>PAID</span></div>
          <div className="r-rule" />
          <div className="r-center r-sub">Thank you! · ကျေးဇူးတင်ပါသည်</div>
        </div>
        <div className="row no-print">
          <button className="btn ghost grow" onClick={onClose}>Done</button>
          <button className="btn grow" onClick={() => window.print()}>Print receipt</button>
        </div>
      </div>
    </div>
  );
}
