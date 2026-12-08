import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';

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
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setState((s) => ({ ...s, loading: false, session: data.session }));
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState((s) => ({ ...s, loading: false, session }));
    });
    return () => {
      cancelled = true;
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
