'use client';

import { useEffect, useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import QRCode from 'qrcode';
import { fb, isConfigured } from '@/lib/firebase';
import { useStaff } from '@/lib/useStaff';
import { ks, slugify } from '@/lib/format';
import { SAMPLE_MENU } from '@/lib/sampleMenu';
import { LangSwitch, pick, useT } from '@/lib/i18n';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';
import SalesDashboard from '@/components/SalesDashboard';

export default function AdminPage() {
  const staff = useStaff();
  const { t } = useT();
  if (!isConfigured) return <NotConfigured />;
  if (staff.loading) return <main className="wrap center"><p className="muted">{t('loading')}</p></main>;
  if (!staff.user) return <LoginForm title="t_admin" />;
  if (!staff.restaurantId) return <CreateRestaurant uid={staff.user.uid} />;
  return <Admin rid={staff.restaurantId} isOwner={staff.role === 'owner'} />;
}

/* ---------- First-time setup ---------- */
function CreateRestaurant({ uid }) {
  const [nameEn, setNameEn] = useState('');
  const [nameMy, setNameMy] = useState('');
  const [rid, setRid] = useState('');
  const [ridTouched, setRidTouched] = useState(false);
  const [tables, setTables] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { t } = useT();
  const slug = ridTouched ? slugify(rid) : slugify(nameEn);

  async function create(e) {
    e.preventDefault();
    if (!slug) return setError('a_enterName');
    setBusy(true);
    setError('');
    const { db } = fb();
    try {
      await setDoc(doc(db, 'restaurants', slug), {
        nameEn: nameEn.trim(),
        nameMy: nameMy.trim(),
        tables: Number(tables),
        paymentNote: 'Pay at the counter, or scan our MMQR with KBZPay, Wave or AYA Pay.',
        ownerUid: uid,
      });
      await setDoc(doc(db, 'staff', uid), { restaurantId: slug, role: 'owner' });
    } catch {
      setError('a_createErr');
    }
    setBusy(false);
  }

  return (
    <main className="wrap center">
      <form className="sheet" onSubmit={create}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="label">{t('a_setup')}</span>
          <LangSwitch />
        </div>
        <h1 className="h2">{t('a_create')}</h1>
        <label className="field" htmlFor="nameEn">
          {t('a_nameEn')}
          <input id="nameEn" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Shwe Taung Teahouse" required />
        </label>
        <label className="field" htmlFor="nameMy">
          {t('a_nameMy')}
          <input id="nameMy" className="my" value={nameMy} onChange={(e) => setNameMy(e.target.value)} placeholder="ရွှေတောင် လက်ဖက်ရည်ဆိုင်" />
        </label>
        <div className="grid2">
          <label className="field" htmlFor="rid">
            {t('a_rid')}
            <input
              id="rid"
              value={ridTouched ? rid : slug}
              onChange={(e) => {
                setRidTouched(true);
                setRid(e.target.value);
              }}
            />
          </label>
          <label className="field" htmlFor="tables">
            {t('a_tables')}
            <input id="tables" type="number" min={1} max={200} value={tables} onChange={(e) => setTables(e.target.value)} />
          </label>
        </div>
        <p className="muted small">{t('a_ridHint', { id: slug || 'your-restaurant' })}</p>
        {error && <div className="notice">{t(error)}</div>}
        <button className="btn" disabled={busy}>{busy ? t('a_creating') : t('a_create')}</button>
      </form>
    </main>
  );
}

/* ---------- Admin ---------- */
function Admin({ rid, isOwner }) {
  const [tab, setTab] = useState('menu');
  const [restaurant, setRestaurant] = useState(null);
  const [menu, setMenu] = useState([]);
  const [costs, setCosts] = useState({}); // dish id -> cost (Ks); stored separately so customers never see it
  const { lang, t } = useT();

  useEffect(() => {
    const { db } = fb();
    const u1 = onSnapshot(doc(db, 'restaurants', rid), (s) => setRestaurant(s.data() || null));
    const u2 = onSnapshot(collection(db, 'restaurants', rid, 'menu'), (s) =>
      setMenu(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)))
    );
    const u3 = onSnapshot(
      collection(db, 'restaurants', rid, 'costs'),
      (s) => setCosts(Object.fromEntries(s.docs.filter((d) => typeof d.data().cost === 'number').map((d) => [d.id, d.data().cost]))),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [rid]);

  return (
    <main className="wide">
      <header className="between no-print">
        <div>
          <span className="label">{t('t_admin')}</span>
          <h1 className="h1">{restaurant ? pick(lang, restaurant.nameEn, restaurant.nameMy) : '…'}</h1>
        </div>
        <div className="row" style={{ alignItems: 'center' }}>
          <LangSwitch />
          <a className="btn ghost sm" href="/kitchen">{t('t_kitchen')}</a>
          <a className="btn ghost sm" href="/cashier">{t('t_cashier')}</a>
          <button className="btn ghost sm" onClick={() => signOut(fb().auth)}>{t('logOut')}</button>
        </div>
      </header>
      <div className="tabs no-print" role="tablist">
        {[['sales', 'a_tabSales'], ['menu', 'a_tabMenu'], ['qr', 'a_tabQr'], ['settings', 'a_tabSettings']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(l)}</button>
        ))}
      </div>
      {tab === 'sales' && <SalesDashboard rid={rid} costs={costs} menu={menu} />}
      {tab === 'menu' && <MenuEditor rid={rid} menu={menu} costs={costs} />}
      {tab === 'qr' && restaurant && <QrCodes rid={rid} restaurant={restaurant} />}
      {tab === 'settings' && restaurant && <Settings rid={rid} restaurant={restaurant} isOwner={isOwner} />}
    </main>
  );
}

const EMPTY = { nameMy: '', nameEn: '', description: '', price: '', cost: '', category: '', categoryMy: '' };

function MenuEditor({ rid, menu, costs }) {
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { lang, t } = useT();
  const categories = useMemo(() => {
    const m = new Map();
    menu.forEach((i) => i.category && !m.has(i.category) && m.set(i.category, i.categoryMy || ''));
    return [...m.entries()];
  }, [menu]);

  const set = (k) => (e) => {
    const v = e.target.value;
    setForm((f) => {
      const next = { ...f, [k]: v };
      // Picking an existing category fills its Burmese name
      if (k === 'category') {
        const match = categories.find(([en]) => en === v);
        if (match && !f.categoryMy) next.categoryMy = match[1];
      }
      return next;
    });
  };

  async function save(e) {
    e.preventDefault();
    const price = Number(form.price);
    if (!form.nameEn.trim() || !(price >= 0)) return setError('a_needName');
    setBusy(true);
    setError('');
    const data = {
      nameMy: form.nameMy.trim(),
      nameEn: form.nameEn.trim(),
      description: form.description.trim(),
      price,
      category: form.category.trim() || 'Menu',
      categoryMy: form.categoryMy.trim(),
    };
    const { db } = fb();
    const cost = String(form.cost).trim() === '' ? null : Number(form.cost);
    try {
      const batch = writeBatch(db);
      const ref = editing ? doc(db, 'restaurants', rid, 'menu', editing) : doc(collection(db, 'restaurants', rid, 'menu'));
      if (editing) batch.update(ref, data);
      else batch.set(ref, { ...data, available: true, sort: (menu.at(-1)?.sort ?? 0) + 1 });
      // The cost lives in a staff-only collection, never on the public menu.
      batch.set(doc(db, 'restaurants', rid, 'costs', ref.id), { cost: cost >= 0 ? cost : null });
      await batch.commit();
      setForm(EMPTY);
      setEditing(null);
    } catch {
      setError('a_saveFail');
    }
    setBusy(false);
  }

  async function loadSample() {
    setBusy(true);
    const { db } = fb();
    const batch = writeBatch(db);
    SAMPLE_MENU.forEach((m, i) => batch.set(doc(collection(db, 'restaurants', rid, 'menu')), { ...m, available: true, sort: i + 1 }));
    try {
      await batch.commit();
    } catch {
      setError('a_sampleFail');
    }
    setBusy(false);
  }

  const toggle = (m) => updateDoc(doc(fb().db, 'restaurants', rid, 'menu', m.id), { available: m.available === false });
  const remove = async (id) => {
    await deleteDoc(doc(fb().db, 'restaurants', rid, 'menu', id));
    setConfirmDelete(null);
  };

  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <form className="sheet" onSubmit={save}>
        <h2 className="h2">{editing ? t('a_editItem') : t('a_addItem')}</h2>
        <label className="field" htmlFor="m-my">{t('a_nameMy')}<input id="m-my" className="my" value={form.nameMy} onChange={set('nameMy')} /></label>
        <label className="field" htmlFor="m-en">{t('a_nameEn')}<input id="m-en" value={form.nameEn} onChange={set('nameEn')} required /></label>
        <label className="field" htmlFor="m-desc">{t('a_desc')}<input id="m-desc" value={form.description} onChange={set('description')} /></label>
        <div className="grid2">
          <label className="field" htmlFor="m-price">{t('a_price')}<input id="m-price" type="number" min={0} step={50} value={form.price} onChange={set('price')} required /></label>
          <label className="field" htmlFor="m-cat">
            {t('a_category')}
            <input id="m-cat" list="cats" value={form.category} onChange={set('category')} placeholder="Drinks" />
            <datalist id="cats">{categories.map(([en]) => <option key={en} value={en} />)}</datalist>
          </label>
        </div>
        <label className="field" htmlFor="m-catmy">{t('a_categoryMy')}<input id="m-catmy" className="my" value={form.categoryMy} onChange={set('categoryMy')} /></label>
        <label className="field" htmlFor="m-cost">
          {t('a_cost')}
          <input id="m-cost" type="number" min={0} step={50} value={form.cost} onChange={set('cost')} placeholder={t('a_costPh')} />
        </label>
        {error && <div className="notice">{t(error)}</div>}
        <div className="row">
          {editing && (
            <button type="button" className="btn ghost grow" onClick={() => { setEditing(null); setForm(EMPTY); }}>{t('cancel')}</button>
          )}
          <button className="btn grow" disabled={busy}>{editing ? t('a_saveChanges') : t('a_addToMenu')}</button>
        </div>
      </form>

      <section className="sheet">
        <div className="between">
          <h2 className="h2">{t('a_menuCount', { n: menu.length })}</h2>
        </div>
        {menu.length === 0 && (
          <div className="notice info">
            <p>{t('a_menuEmpty')}</p>
            <button className="btn sm" style={{ marginTop: 10 }} onClick={loadSample} disabled={busy}>{t('a_addSample')}</button>
          </div>
        )}
        {menu.map((m) => (
          <div key={m.id} className={`menu-row ${m.available === false ? 'off' : ''}`}>
            <div style={{ minWidth: 0 }}>
              <div><b>{pick(lang, m.nameEn, m.nameMy)}</b> <span className={`muted small ${lang === 'my' ? '' : 'my'}`}>{lang === 'my' ? (m.nameMy ? m.nameEn : '') : m.nameMy}</span></div>
              <div className="muted small num">
                {pick(lang, m.category, m.categoryMy)} · {ks(m.price)}
                {' · '}
                {typeof costs[m.id] === 'number'
                  ? t('a_cost_line', { cost: ks(costs[m.id]), pct: m.price ? Math.round(((m.price - costs[m.id]) / m.price) * 100) : 0 })
                  : t('a_noCost')}
                {m.available === false ? ` · ${t('a_soldOut')}` : ''}
              </div>
            </div>
            <div className="row">
              <button className="btn ghost sm" onClick={() => toggle(m)}>{m.available === false ? t('a_backInStock') : t('a_soldOut')}</button>
              <button className="btn ghost sm" onClick={() => { setEditing(m.id); setForm({ ...EMPTY, ...m, price: String(m.price), cost: typeof costs[m.id] === 'number' ? String(costs[m.id]) : '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t('a_edit')}</button>
              {confirmDelete === m.id ? (
                <button className="btn danger sm" onClick={() => remove(m.id)}>{t('a_confirmDelete')}</button>
              ) : (
                <button className="btn danger sm" onClick={() => setConfirmDelete(m.id)}>{t('a_delete')}</button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function QrCodes({ rid, restaurant }) {
  const [codes, setCodes] = useState([]);
  const { t } = useT();
  useEffect(() => {
    const origin = window.location.origin;
    const n = restaurant.tables || 0;
    Promise.all(
      Array.from({ length: n }, (_, i) => {
        const url = `${origin}/r/${encodeURIComponent(rid)}/t/${i + 1}`;
        return QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: 'M' }).then((src) => ({ table: i + 1, url, src }));
      })
    ).then(setCodes);
  }, [rid, restaurant.tables]);

  return (
    <>
      <div className="between no-print">
        <p className="muted">{t('a_qrDesc')}</p>
        <button className="btn" onClick={() => window.print()}>{t('a_printQr')}</button>
      </div>
      <div className="qr-grid">
        {codes.map((c) => (
          <div key={c.table} className="qr-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.src} alt={`QR code for table ${c.table}`} />
            <b>Table {c.table}</b>
            <span className="my" style={{ fontSize: 14 }}>ဖုန်းဖြင့် စကင်ဖတ်ပြီး မှာယူပါ</span>
            <span style={{ fontSize: 12, opacity: 0.7 }}>Scan to see the menu and order</span>
            <a className="no-print small" href={c.url} target="_blank" rel="noreferrer">{t('a_openLink')}</a>
          </div>
        ))}
      </div>
    </>
  );
}

function Settings({ rid, restaurant, isOwner }) {
  const [f, setF] = useState({
    nameEn: restaurant.nameEn || '',
    nameMy: restaurant.nameMy || '',
    tables: restaurant.tables || 1,
    paymentNote: restaurant.paymentNote || '',
  });
  const [msg, setMsg] = useState('');
  const { t } = useT();
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setMsg('');
    try {
      await updateDoc(doc(fb().db, 'restaurants', rid), {
        nameEn: f.nameEn.trim(),
        nameMy: f.nameMy.trim(),
        tables: Math.max(1, Math.min(200, parseInt(f.tables, 10) || 1)),
        paymentNote: f.paymentNote.trim(),
      });
      setMsg('a_saved');
    } catch {
      setMsg('a_settingsFail');
    }
  }

  return (
    <form className="sheet" onSubmit={save} style={{ maxWidth: 560 }}>
      <h2 className="h2">{t('a_settingsTitle')}</h2>
      {!isOwner && <div className="notice info">{t('a_ownerOnly')}</div>}
      <label className="field" htmlFor="s-en">{t('a_nameEn')}<input id="s-en" value={f.nameEn} onChange={set('nameEn')} /></label>
      <label className="field" htmlFor="s-my">{t('a_nameMy')}<input id="s-my" className="my" value={f.nameMy} onChange={set('nameMy')} /></label>
      <label className="field" htmlFor="s-tables">{t('a_tables')}<input id="s-tables" type="number" min={1} max={200} value={f.tables} onChange={set('tables')} /></label>
      <label className="field" htmlFor="s-pay">
        {t('a_payNote')}
        <textarea id="s-pay" value={f.paymentNote} onChange={set('paymentNote')} />
      </label>
      <p className="muted small">{t('a_ridLabel')}: <code>{rid}</code></p>
      {msg && <div className={`notice ${msg === 'a_saved' ? 'info' : ''}`}>{t(msg)}</div>}
      <button className="btn" disabled={!isOwner}>{t('a_saveSettings')}</button>
    </form>
  );
}
