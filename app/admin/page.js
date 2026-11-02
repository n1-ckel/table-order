'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { fb, isConfigured } from '@/lib/staffFirebase';
import { useStaff } from '@/lib/useStaff';
import { ks, slugify } from '@/lib/format';
import { SAMPLE_MENU } from '@/lib/sampleMenu';
import { LangSwitch, pick, useT } from '@/lib/i18n';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';
import dynamic from 'next/dynamic';

// Loaded only when its tab is opened, so the page starts faster on slow phones.
const SalesDashboard = dynamic(() => import('@/components/SalesDashboard'), { ssr: false });
import { NoAccess } from '@/components/StaffGate';
import { createLogin } from '@/lib/staffFirebase';
import { PERMS, isAdminRole } from '@/lib/roles';
import { canCreateRestaurant } from '@/lib/platform';
import { squarePhoto } from '@/lib/photo';
import DishPhoto from '@/components/DishPhoto';

export default function AdminPage() {
  const staff = useStaff();
  const { t } = useT();
  if (!isConfigured) return <NotConfigured />;
  if (staff.loading) return <main className="wrap center"><p className="muted">{t('loading')}</p></main>;
  if (!staff.user) return <LoginForm title="t_admin" />;
  if (!staff.restaurantId) {
    if (canCreateRestaurant(staff.user.email)) return <CreateRestaurant uid={staff.user.uid} />;
    return (
      <main className="wrap center">
        <div className="sheet">
          <h1 className="h2">{t('s_noRestaurant')}</h1>
          <p className="muted">{t('s_notLinked')}</p>
          <button className="btn ghost" onClick={() => signOut(fb().auth)}>Log out</button>
        </div>
      </main>
    );
  }
  if (!isAdminRole(staff.role)) return <NoAccess staff={staff} />;
  return <Admin rid={staff.restaurantId} uid={staff.user.uid} />;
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
      await setDoc(doc(db, 'staff', uid), { restaurantId: slug, role: 'owner', email: fb().auth.currentUser?.email || '' });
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
function Admin({ rid, uid }) {
  const [tab, setTab] = useState('sales');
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
          <h1 className="h1">{restaurant ? restaurant.nameEn : '…'}</h1>
        </div>
        <div className="head-stack">
          <LangSwitch />
          <div className="row">
            <a className="btn ghost sm" href="/kitchen">{t('t_kitchen')}</a>
            <a className="btn ghost sm" href="/cashier">{t('t_cashier')}</a>
            <button className="btn ghost sm" onClick={() => signOut(fb().auth)}>{t('logOut')}</button>
          </div>
        </div>
      </header>
      <div className="tabs no-print" role="tablist">
        {[['sales', 'a_tabSales'], ['menu', 'a_tabMenu'], ['qr', 'a_tabQr'], ['staff', 'a_tabStaff'], ['settings', 'a_tabSettings']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(l)}</button>
        ))}
      </div>
      {tab === 'sales' && <SalesDashboard rid={rid} costs={costs} menu={menu} />}
      {tab === 'menu' && <MenuEditor rid={rid} menu={menu} costs={costs} />}
      {tab === 'qr' && restaurant && <QrCodes rid={rid} restaurant={restaurant} />}
      {tab === 'staff' && restaurant && <StaffAccounts rid={rid} restaurant={restaurant} myUid={uid} />}
      {tab === 'settings' && restaurant && <Settings rid={rid} restaurant={restaurant} />}
    </main>
  );
}

const EMPTY = { nameMy: '', nameEn: '', description: '', price: '', cost: '', category: '', categoryMy: '', photo: '' };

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
      photo: form.photo || '',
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
        <div className="field">
          {t('a_photo')}
          <div className="photo-pick">
            <DishPhoto src={form.photo} name={form.nameEn} size={88} />
            <div className="row">
              <label className="btn ghost sm" htmlFor="m-photo" style={{ cursor: 'pointer' }}>
                {form.photo ? t('a_photoChange') : t('a_photoAdd')}
              </label>
              <input
                id="m-photo"
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const photo = await squarePhoto(file);
                    setForm((f) => ({ ...f, photo }));
                  } catch {
                    setError('a_photoFail');
                  }
                }}
              />
              {form.photo && (
                <button type="button" className="btn ghost sm" onClick={() => setForm((f) => ({ ...f, photo: '' }))}>
                  {t('a_photoRemove')}
                </button>
              )}
            </div>
          </div>
          <span className="muted small" style={{ fontWeight: 400 }}>{t('a_photoHint')}</span>
        </div>
        <div className="grid2">
          <label className="field" htmlFor="m-price">{t('a_price')}<input id="m-price" type="number" min={0} step={50} value={form.price} onChange={set('price')} required /></label>
          <label className="field" htmlFor="m-cat">
            {t('a_category')}
            <input id="m-cat" list="cats" value={form.category} onChange={set('category')} placeholder="Drinks" />
            <datalist id="cats">{categories.map(([en]) => <option key={en} value={en} />)}</datalist>
          </label>
        </div>
        <label className="field" htmlFor="m-catmy">{t('a_categoryMy')}<input id="m-catmy" className="my" value={form.categoryMy} onChange={set('categoryMy')} /></label>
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
            <div style={{ minWidth: 0, display: 'flex', gap: 12, alignItems: 'center' }}>
              <DishPhoto src={m.photo} name={m.nameEn} size={48} />
              <div style={{ minWidth: 0 }}>
              <div><b>{pick(lang, m.nameEn, m.nameMy)}</b> <span className={`muted small ${lang === 'my' ? '' : 'my'}`}>{lang === 'my' ? (m.nameMy ? m.nameEn : '') : m.nameMy}</span></div>
              <div className="muted small num">
                {pick(lang, m.category, m.categoryMy)} · {ks(m.price)}
                {m.available === false ? ` · ${t('a_soldOut')}` : ''}
              </div>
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
        return import('qrcode').then(({ default: QRCode }) => QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: 'M' }).then((src) => ({ table: i + 1, url, src })));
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

function Settings({ rid, restaurant }) {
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
      <label className="field" htmlFor="s-en">{t('a_nameEn')}<input id="s-en" value={f.nameEn} onChange={set('nameEn')} /></label>
      <label className="field" htmlFor="s-my">{t('a_nameMy')}<input id="s-my" className="my" value={f.nameMy} onChange={set('nameMy')} /></label>
      <label className="field" htmlFor="s-tables">{t('a_tables')}<input id="s-tables" type="number" min={1} max={200} value={f.tables} onChange={set('tables')} /></label>
      <label className="field" htmlFor="s-pay">
        {t('a_payNote')}
        <textarea id="s-pay" value={f.paymentNote} onChange={set('paymentNote')} />
      </label>
      <p className="muted small">{t('a_ridLabel')}: <code>{rid}</code></p>
      {msg && <div className={`notice ${msg === 'a_saved' ? 'info' : ''}`}>{t(msg)}</div>}
      <button className="btn">{t('a_saveSettings')}</button>
    </form>
  );
}

/* ---------- Staff accounts and roles ---------- */
const DEFAULT_ROLES = [
  { name: 'Kitchen', perms: ['kitchen', 'cancel', 'soldout'], sort: 1 },
  { name: 'Cashier', perms: ['cashier'], sort: 2 },
];

function PermChips({ perms, all }) {
  const { t } = useT();
  if (all) return <span className="chip-perm all">{t('perm_all')}</span>;
  if (!perms?.length) return <span className="chip-perm none">{t('perm_none')}</span>;
  return PERMS.filter((p) => perms.includes(p)).map((p) => (
    <span key={p} className="chip-perm">{t(`perm_${p}`)}</span>
  ));
}

function StaffAccounts({ rid, restaurant, myUid }) {
  const { t } = useT();
  const [list, setList] = useState(null);
  const [roles, setRoles] = useState(null);
  const [form, setForm] = useState({ email: '', password: '', access: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, key, vars }
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [confirmRoleDelete, setConfirmRoleDelete] = useState(null);
  const seeded = useRef(false);
  const { db } = fb();

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'staff'), where('restaurantId', '==', rid)),
      (s) => setList(s.docs.map((d) => ({ uid: d.id, ...d.data() }))),
      () => setList('error')
    );
    const u2 = onSnapshot(
      collection(db, 'restaurants', rid, 'roles'),
      { includeMetadataChanges: true },
      (s) => {
        // First visit: create the two starter roles (only once the server confirms there are none).
        if (s.empty && !s.metadata.fromCache && !seeded.current) {
          seeded.current = true;
          const batch = writeBatch(db);
          DEFAULT_ROLES.forEach((r) => batch.set(doc(collection(db, 'restaurants', rid, 'roles')), r));
          batch.commit().catch(() => {});
        }
        setRoles(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)));
      },
      () => setRoles([])
    );
    return () => {
      u1();
      u2();
    };
  }, [rid, db]);

  const roleById = Object.fromEntries((roles || []).map((r) => [r.id, r]));
  const isAdminRec = (s) => s.uid === restaurant.ownerUid || isAdminRole(s.role);
  // What to write on a staff record for a chosen access value: 'admin', a role id, or '' (no role).
  const accessData = (value) =>
    value === 'admin'
      ? { role: 'admin', roleId: null, perms: [] }
      : { role: 'staff', roleId: value || null, perms: value && roleById[value] ? roleById[value].perms || [] : [] };
  const accessOf = (s) => (isAdminRole(s.role) ? 'admin' : s.roleId && roleById[s.roleId] ? s.roleId : '');

  const ERR = {
    'auth/invalid-email': 'st_errEmail',
    'auth/weak-password': 'st_errPassword',
    'auth/network-request-failed': 's_errNet',
    'auth/too-many-requests': 's_errTooMany',
    'auth/admin-restricted-operation': 'st_errSignupOff',
    'auth/operation-not-allowed': 'st_errSignupOff',
    exists: 'st_errExists',
  };

  const accessValue = form.access || roles?.[0]?.id || 'admin';

  async function add(e) {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (form.password.length < 8) return setMsg({ key: 'st_errPassword' });
    setBusy(true);
    setMsg(null);
    try {
      const uid = await createLogin(email, form.password);
      if (uid === myUid || uid === restaurant.ownerUid) throw Object.assign(new Error('self'), { code: 'self' });
      await setDoc(doc(db, 'staff', uid), { restaurantId: rid, email, ...accessData(accessValue) });
      setMsg({ ok: true, key: 'st_added', vars: { email } });
      setForm({ email: '', password: '', access: form.access });
    } catch (err) {
      console.error('Create account failed', err);
      const known = err.code === 'self' ? 'st_errSelf' : ERR[err.code];
      setMsg(known ? { key: known } : { key: 'st_errCreate', vars: { code: err.code || err.message || 'unknown' } });
    }
    setBusy(false);
  }

  async function setAccess(s, value) {
    setMsg(null);
    try {
      await updateDoc(doc(db, 'staff', s.uid), accessData(value));
    } catch {
      setMsg({ key: 'st_errFailed' });
    }
  }

  async function removeAccount(s) {
    try {
      await deleteDoc(doc(db, 'staff', s.uid));
    } catch {
      setMsg({ key: 'st_errFailed' });
    }
    setConfirmRemove(null);
  }

  const members = (roleId) => (Array.isArray(list) ? list.filter((s) => !isAdminRec(s) && s.roleId === roleId) : []);

  // Saving a role also updates everyone who has it, so their access changes straight away.
  async function saveRole(role, changes) {
    setMsg(null);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'restaurants', rid, 'roles', role.id), changes);
      if (changes.perms) members(role.id).forEach((s) => batch.update(doc(db, 'staff', s.uid), { perms: changes.perms }));
      await batch.commit();
    } catch {
      setMsg({ key: 'st_errFailed' });
    }
  }

  async function addRole() {
    try {
      await addDoc(collection(db, 'restaurants', rid, 'roles'), {
        name: t('st_newRoleName'),
        perms: [],
        sort: Math.max(0, ...(roles || []).map((r) => r.sort ?? 0)) + 1,
      });
    } catch {
      setMsg({ key: 'st_errFailed' });
    }
  }

  async function deleteRole(role) {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'restaurants', rid, 'roles', role.id));
      members(role.id).forEach((s) => batch.update(doc(db, 'staff', s.uid), { roleId: null, perms: [] }));
      await batch.commit();
    } catch {
      setMsg({ key: 'st_errFailed' });
    }
    setConfirmRoleDelete(null);
  }

  const sorted = Array.isArray(list)
    ? [...list].sort((a, b) => {
        const rank = (s) => (s.uid === restaurant.ownerUid ? 0 : isAdminRole(s.role) ? 1 : 2);
        return rank(a) - rank(b) || (a.email || '').localeCompare(b.email || '');
      })
    : [];

  const AccessOptions = () => (
    <>
      <option value="admin">{t('st_adminOption')}</option>
      {(roles || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
    </>
  );

  return (
    <div className="staff-grid">
      <section className="sheet">
        <h2 className="h2">{t('st_accounts')}</h2>
        <p className="muted small">{t('st_accountsDesc')}</p>
        {msg && <div className={`notice ${msg.ok ? 'info' : ''}`}>{t(msg.key, msg.vars)}</div>}
        {list === null && <p className="muted">{t('loading')}</p>}
        {list === 'error' && <div className="notice">{t('st_errLoad')}</div>}
        {sorted.map((s) => {
          const isOwnerRow = s.uid === restaurant.ownerUid;
          const isMe = s.uid === myUid;
          const value = accessOf(s);
          return (
            <div key={s.uid} className="staff-row">
              <div style={{ minWidth: 0 }}>
                <div style={{ overflowWrap: 'anywhere' }}>
                  <b>{s.email || (isMe ? t('st_you') : `${t('st_noEmail')} (${s.uid.slice(0, 6)})`)}</b>
                  {isMe && s.email && <span className="muted small"> · {t('st_you')}</span>}
                </div>
                <div className="role-line">
                  <span className={`role-name ${isAdminRec(s) ? 'admin' : value ? '' : 'none'}`}>
                    {isOwnerRow ? t('role_owner') : isAdminRole(s.role) ? t('role_admin') : value ? roleById[value].name : t('st_noRoleShort')}
                  </span>
                  <PermChips perms={s.perms} all={isAdminRec(s)} />
                </div>
              </div>
              {!isOwnerRow && !isMe && (
                <div className="row">
                  <select className="search" aria-label={t('st_role')} value={value} onChange={(e) => setAccess(s, e.target.value)}>
                    {!value && <option value="">{t('st_noRoleShort')}</option>}
                    <AccessOptions />
                  </select>
                  {confirmRemove === s.uid ? (
                    <button className="btn danger sm" onClick={() => removeAccount(s)}>{t('st_confirmRemove')}</button>
                  ) : (
                    <button className="btn danger sm" onClick={() => setConfirmRemove(s.uid)}>{t('st_remove')}</button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <form className="sheet" onSubmit={add}>
        <h2 className="h2">{t('st_add')}</h2>
        <p className="muted small">{t('st_addDesc')}</p>
        <label className="field" htmlFor="st-email">
          {t('s_email')}
          <input id="st-email" type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </label>
        <label className="field" htmlFor="st-pass">
          {t('s_password')}
          <input id="st-pass" type="text" autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </label>
        <label className="field" htmlFor="st-role">
          {t('st_role')}
          <select id="st-role" value={accessValue} onChange={(e) => setForm({ ...form, access: e.target.value })}>
            <AccessOptions />
          </select>
        </label>
        <div className="role-line">
          <PermChips perms={roleById[accessValue]?.perms} all={accessValue === 'admin'} />
        </div>
        <button className="btn" disabled={busy}>{busy ? t('st_adding') : t('st_addBtn')}</button>
      </form>

      <section className="sheet roles-sheet">
        <div className="between">
          <h2 className="h2">{t('st_roles')}</h2>
          <button type="button" className="btn ghost sm" onClick={addRole}>{t('st_newRole')}</button>
        </div>
        <p className="muted small">{t('st_rolesDesc')}</p>
        <div className="role-card admin">
          <b>{t('role_admin')}</b>
          <span className="muted small">{t('st_adminDesc')}</span>
        </div>
        {roles === null && <p className="muted">{t('loading')}</p>}
        {roles?.map((r) => (
          <div key={r.id} className="role-card">
            <div className="between">
              <input
                className="role-title"
                aria-label={t('st_roleName')}
                defaultValue={r.name}
                key={r.name}
                maxLength={30}
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (name && name !== r.name) saveRole(r, { name });
                  else e.target.value = r.name;
                }}
              />
              <span className="muted small">{t('st_members', { n: members(r.id).length })}</span>
            </div>
            <div className="perm-list">
              {PERMS.map((p) => (
                <label key={p} className="perm">
                  <input
                    type="checkbox"
                    checked={(r.perms || []).includes(p)}
                    onChange={(e) => {
                      const perms = e.target.checked ? [...new Set([...(r.perms || []), p])] : (r.perms || []).filter((x) => x !== p);
                      saveRole(r, { perms: PERMS.filter((x) => perms.includes(x)) });
                    }}
                  />
                  <span>
                    <b>{t(`perm_${p}`)}</b>
                    <span className="muted small">{t(`perm_${p}_d`)}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              {confirmRoleDelete === r.id ? (
                <button type="button" className="btn danger sm" onClick={() => deleteRole(r)}>
                  {members(r.id).length ? t('st_confirmDeleteRoleN', { n: members(r.id).length }) : t('a_confirmDelete')}
                </button>
              ) : (
                <button type="button" className="btn danger sm" onClick={() => setConfirmRoleDelete(r.id)}>{t('st_deleteRole')}</button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
