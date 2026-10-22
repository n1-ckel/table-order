'use client';

import { useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { fb, isConfigured } from '@/lib/firebase';
import { useStaff } from '@/lib/useStaff';
import { ks, timeAgo, toMillis } from '@/lib/format';
import LoginForm from '@/components/LoginForm';
import NotConfigured from '@/components/NotConfigured';

export default function KitchenPage() {
  const staff = useStaff();
  if (!isConfigured) return <NotConfigured />;
  if (staff.loading) return <main className="wrap center"><p className="muted">Loading…</p></main>;
  if (!staff.user) return <LoginForm title="Kitchen screen" />;
  if (!staff.restaurantId) {
    return (
      <main className="wrap center">
        <div className="sheet">
          <h1 className="h2">No restaurant linked to this account</h1>
          <p>Set up your restaurant first on the <a href="/admin">Menu &amp; settings</a> page.</p>
          <button className="btn ghost" onClick={() => signOut(fb().auth)}>Log out</button>
        </div>
      </main>
    );
  }
  return <Kitchen rid={staff.restaurantId} />;
}

const NEXT = {
  new: { to: 'preparing', label: 'Start preparing', cls: 'btn sm' },
  preparing: { to: 'served', label: 'Mark served', cls: 'btn jade sm' },
  served: { to: 'paid', label: 'Mark paid', cls: 'btn ghost sm' },
};

function Kitchen({ rid }) {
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
      () => setError("Can't load orders. Check that this account is linked to the restaurant.")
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
      setError("This device won't keep the screen on automatically. Turn off auto-lock in its settings.");
    }
  }

  async function setStatus(id, status) {
    setFlash((f) => {
      const n = new Set(f);
      n.delete(id);
      return n;
    });
    try {
      await updateDoc(doc(fb().db, 'restaurants', rid, 'orders', id), { status, updatedAt: serverTimestamp() });
    } catch {
      setError("Couldn't update that order. Try again.");
    }
  }

  const priceMismatch = (o) =>
    prices && o.items.some((i) => prices[i.id] !== undefined && prices[i.id] !== i.price);

  const byOldest = (a, b) => toMillis(a.createdAt) - toMillis(b.createdAt);
  const lane = (s) => orders.filter((o) => o.status === s).sort(byOldest);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const paidToday = orders
    .filter((o) => o.status === 'paid' && toMillis(o.updatedAt || o.createdAt) >= startOfDay.getTime())
    .reduce((a, o) => a + (o.total || 0), 0);
  const open = orders.filter((o) => NEXT[o.status]).length;

  return (
    <main className="wide">
      <header className="between">
        <div>
          <span className="label">Kitchen screen</span>
          <h1 className="h1">{restaurant?.nameEn || '…'}</h1>
        </div>
        <div className="stats">
          <span>Open orders <b className="num">{open}</b></span>
          <span>Paid today <b className="num">{ks(paidToday)}</b></span>
          <button className="btn ghost sm" onClick={toggleSound}>{sound ? 'Sound on' : 'Turn on sound'}</button>
          {!awake && <button className="btn ghost sm" onClick={keepAwake}>Keep screen on</button>}
          <button className="btn ghost sm" onClick={() => signOut(fb().auth)}>Log out</button>
        </div>
      </header>

      {offline && loaded && (
        <div className="notice">No internet. Showing the last orders received; new orders will appear when the connection is back.</div>
      )}
      {error && <div className="notice">{error}</div>}
      {!loaded && !error && <div className="notice info">Loading orders…</div>}

      <div className="lanes">
        {[
          ['new', 'New', 'No new orders.'],
          ['preparing', 'Preparing', 'Nothing being prepared.'],
          ['served', 'Served · waiting to pay', 'No tables waiting to pay.'],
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
                    <b>Table {o.table}</b>
                    <span className="muted small">{timeAgo(o.createdAt)}</span>
                  </div>
                  <div className="t-items">
                    {o.items.map((i) => (
                      <div key={i.id}>
                        <span className="qx num">{i.qty}×</span>
                        <span>
                          {i.nameEn} <span className="my muted small">{i.nameMy}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  {o.note && <div className="t-note">{o.note}</div>}
                  {priceMismatch(o) && <span className="chip">Prices differ from menu · check total</span>}
                  <div className="between">
                    <b className="num">{ks(o.total)}</b>
                    <div className="row">
                      {o.status === 'new' && (
                        <button className="btn danger sm" onClick={() => setStatus(o.id, 'cancelled')}>Cancel</button>
                      )}
                      <button className={NEXT[o.status].cls} onClick={() => setStatus(o.id, NEXT[o.status].to)}>
                        {NEXT[o.status].label}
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
