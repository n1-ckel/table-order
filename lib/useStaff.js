'use client';

import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { fb, isConfigured } from './firebase';

// Who is logged in, and which restaurant they work at (from staff/{uid}).
export function useStaff() {
  const [state, setState] = useState({ loading: true, user: null, restaurantId: null, role: null });

  useEffect(() => {
    if (!isConfigured) {
      setState({ loading: false, user: null, restaurantId: null, role: null });
      return;
    }
    const { auth, db } = fb();
    let unsubStaff = null;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubStaff) {
        unsubStaff();
        unsubStaff = null;
      }
      if (!user) {
        setState({ loading: false, user: null, restaurantId: null, role: null });
        return;
      }
      setState((s) => ({ ...s, loading: true, user }));
      unsubStaff = onSnapshot(
        doc(db, 'staff', user.uid),
        (snap) => {
          const d = snap.data();
          setState({ loading: false, user, restaurantId: d?.restaurantId || null, role: d?.role || null });
        },
        () => setState({ loading: false, user, restaurantId: null, role: null })
      );
    });
    return () => {
      unsubAuth();
      if (unsubStaff) unsubStaff();
    };
  }, []);

  return state;
}
