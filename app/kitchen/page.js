'use client';

import { useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { fb } from '@/lib/staffFirebase';
import { ks, toMillis } from '@/lib/format';
import { LangSwitch, ago, pick, useT } from '@/lib/i18n';
import StaffGate from '@/components/StaffGate';
import SoldOutPanel from '@/components/SoldOutPanel';
import ScreenLinks from '@/components/ScreenLinks';
import { can } from '@/lib/roles';

export default function KitchenPage() {
  return <StaffGate title="t_kitchen" need="kitchen">{(rid, staff) => <Kitchen rid={rid} staff={staff} />}</StaffGate>;
}

// The kitchen only handles cooking: New → Preparing → Served. Served orders go to the
// cashier screen (/cashier), where the table's bill is checked out.
const NEXT = {
  new: { to: 'preparing', label: 'k_start', cls: 'btn sm' },
  preparing: { to: 'served', label: 'k_served', cls: 'btn jade sm' },
};

function Kitchen({ rid, staff }) {
  const [soldOut, setSoldOut] = useState(false);
  const [restaurant, setRestaurant] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [prices, setPrices] = useState(null);
  const [offline, setOffline] = useState(false);
  const [sound, setSound] = useState(false);
  const [awake, setAwake] = useState(false);
  const [flash, setFlash] = useState(() => new Set());
  const [error, setError] = useState('');
  const [, tick] = useState(0);
  const { lang, t } = useT();
  const audioRef = useRef(null);
  const soundRef = useRef(false);
  soundRef.current = sound;

  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const { db } = fb();
    const u1 = onSnapshot(doc(db, 'restaurants', rid), (s) => setRestaurant(s.data() || null));
    const u2 = onSnapshot(collection(db, 'restaurants', rid, 'menu'), (s) =>
      setPrices(Object.fromEntries(s.docs.map((d) => [d.id, d.data().price])))
    );
    let first = true;
    const q = query(collection(db, 'restaurants', rid, 'orders'), orderBy('createdAt', 'desc'), limit(300));
    const u3 = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setOffline(snap.metadata.fromCache);
        if (!first) {
          const fresh = snap
            .docChanges()
            .filter((c) => c.type === 'added')
            .map((c) => ({ id: c.doc.id, ...c.doc.data({ serverTimestamps: 'estimate' }) }))
            .filter((o) => o.status === 'new' && Date.now() - toMillis(o.createdAt) < 5 * 60000);
          if (fresh.length) {
            setFlash((f) => new Set([...f, ...fresh.map((o) => o.id)]));
            beep();
          }
        }
        first = false;
        setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })));
        setLoaded(true);
      },
      () => setError('k_loadFail')
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [rid]);

  function beep() {
    const ctx = audioRef.current;
    if (!soundRef.current || !ctx) return;
    const t = ctx.currentTime;
    [0, 0.2].forEach((off, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime(0.35, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t + off);
      o.stop(t + off + 0.2);
    });
  }

  function toggleSound() {
    try {
      audioRef.current = audioRef.current || new (window.AudioContext || window.webkitAudioContext)();
      audioRef.current.resume();
    } catch {}
    const on = !sound;
    setSound(on);
    soundRef.current = on;
    if (on) beep();
  }

  async function keepAwake() {
    try {
      await navigator.wakeLock.request('screen');
      setAwake(true);
    } catch {
      setError('k_awakeFail');
    }
  }

  async function setStatus(id, status) {
    setFlash((f) => {
      const n = new Set(f);
      n.delete(id);
      return n;
    });
    try {
      // `by` records which staff account made the change (for the cancelled-orders log).
      const { db, auth } = fb();
      await updateDoc(doc(db, 'restaurants', rid, 'orders', id), {
        status,
        updatedAt: serverTimestamp(),
        by: auth.currentUser?.email || '',
      });
    } catch {
      setError('k_updateFail');
    }
  }

  const priceMismatch = (o) =>
    prices && o.items.some((i) => prices[i.id] !== undefined && prices[i.id] !== i.price);

  const byOldest = (a, b) => toMillis(a.createdAt) - toMillis(b.createdAt);
  const lane = (s) => orders.filter((o) => o.status === s).sort(byOldest);
  const inKitchen = orders.filter((o) => NEXT[o.status]).length;

  return (
    <main className="wide">
      <header className="between">
        <div>
          <span className="label">{t('t_kitchen')}</span>
          <h1 className="h1">{restaurant ? restaurant.nameEn : '…'}</h1>
        </div>
        <div className="head-stack">
        <LangSwitch />
        <div className="stats">
          <span>{t('k_inKitchen')} <b className="num">{inKitchen}</b></span>
          <button className="btn ghost sm" onClick={toggleSound}>{sound ? t('k_soundOn') : t('k_soundOff')}</button>
          {!awake && <button className="btn ghost sm" onClick={keepAwake}>{t('k_awake')}</button>}
          <button className="btn ghost sm" onClick={() => signOut(fb().auth)}>{t('logOut')}</button>
        </div>
        <ScreenLinks staff={staff} here="kitchen" onSoldOut={() => setSoldOut(true)} />
        </div>
      </header>
      {soldOut && <SoldOutPanel rid={rid} onClose={() => setSoldOut(false)} />}

      {offline && loaded && (
        <div className="notice">{t('k_offline')}</div>
      )}
      {error && <div className="notice">{t(error)}</div>}
      {!loaded && !error && <div className="notice info">{t('k_loading')}</div>}

      <div className="lanes">
        {[
          ['new', t('st_new'), t('k_noNew')],
          ['preparing', t('st_preparing'), t('k_noPrep')],
        ].map(([key, title, empty]) => {
          const list = lane(key);
          return (
            <section key={key} className={`lane ${key}`}>
              <div className="lane-h">
                <span>{title}</span>
                <span className="count num">{list.length}</span>
              </div>
              {list.length === 0 && <div className="empty">{empty}</div>}
              {list.map((o) => (
                <article key={o.id} className={`ticket ${o.status} ${flash.has(o.id) ? 'flash' : ''}`}>
                  <div className="t-top">
                    <b>{t('table')} {o.table}</b>
                    <span className="muted small">{ago(o.createdAt, t)}</span>
                  </div>
                  <div className="t-items">
                    {o.items.map((i) => (
                      <div key={i.id}>
                        <span className="qx num">{i.qty}×</span>
                        <span>
                          {pick(lang, i.nameEn, i.nameMy)}{' '}
                          {i.nameMy && <span className={`muted small ${lang === 'my' ? '' : 'my'}`}>{lang === 'my' ? i.nameEn : i.nameMy}</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                  {o.note && <div className="t-note">{o.note}</div>}
                  {priceMismatch(o) && <span className="chip">{t('k_priceDiff')}</span>}
                  <div className="between">
                    <b className="num">{ks(o.total)}</b>
                    <div className="row">
                      {o.status === 'new' && can(staff, 'cancel') && (
                        <button className="btn danger sm" onClick={() => setStatus(o.id, 'cancelled')}>{t('cancel')}</button>
                      )}
                      <button className={NEXT[o.status].cls} onClick={() => setStatus(o.id, NEXT[o.status].to)}>
                        {t(NEXT[o.status].label)}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </main>
  );
}

