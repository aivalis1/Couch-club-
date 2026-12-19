import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { savedSession, supabase } from './supabase';

/** How long opening waits for the server to renew an expired sign-in. */
const SLOW_START_MS = 3000;

interface AuthState {
  /** False in demo mode, when the Supabase keys are not set. */
  configured: boolean;
  /** True until the saved session has been read from storage. */
  loading: boolean;
  session: Session | null;
}

const AuthContext = createContext<AuthState>({ configured: false, loading: false, session: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    configured: !!supabase,
    loading: !!supabase,
    session: null,
  });

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    const open = (session: Session | null) => {
      if (!cancelled) setState((s) => ({ ...s, loading: false, session }));
    };
    // Opening waits for the saved sign-in. When it has expired, getSession()
    // renews it over the network first, which on a slow connection (often a
    // TV's) could keep the app on its spinner for a long time, or for good if
    // it failed. So after a few seconds, or on a failure, open on the sign-in
    // saved on the device; the renewed one replaces it when it arrives.
    const fallback = setTimeout(() => void savedSession().then((saved) => setState((s) => (s.loading && !cancelled ? { ...s, loading: false, session: saved } : s))), SLOW_START_MS);
    supabase.auth
      .getSession()
      // A renewal that failed for want of a connection is not a sign-out.
      .then(({ data, error }) => (data.session || !error ? open(data.session) : savedSession().then(open)))
      .catch(() => savedSession().then(open))
      .finally(() => clearTimeout(fallback));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState((s) => ({ ...s, loading: false, session }));
    });
    return () => {
      cancelled = true;
      clearTimeout(fallback);
      data.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export type AuthRoute = 'sign-in' | 'home' | 'stay';

/**
 * Where the auth gate should send someone: signed-out people go to sign-in,
 * signed-in people leave it, and demo mode never redirects.
 */
export function authRedirect(state: AuthState, onSignInScreen: boolean): AuthRoute {
  if (!state.configured || state.loading) return 'stay';
  if (!state.session && !onSignInScreen) return 'sign-in';
  if (state.session && onSignInScreen) return 'home';
  return 'stay';
}
