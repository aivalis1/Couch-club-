import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * The Supabase client, or null until EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY are set (see .env.example). Without them the
 * app runs in demo mode with a sample board.
 * Only the public anon key ships in the app; provider keys stay server-side.
 */
export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          // On the web the browser's own storage keeps you signed in.
          storage: Platform.OS === 'web' ? undefined : AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          // On the web, Google sign-in comes back to /auth-callback?code=…
          // and the client finishes it from the address bar.
          detectSessionInUrl: Platform.OS === 'web',
          // Google sign-in comes back to the app with a one-time code.
          flowType: 'pkce',
        },
      })
    : null;

// Refresh the session only while the app is in the foreground, as Supabase
// recommends for React Native.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/**
 * The sign-in saved on this device, read straight from storage without asking
 * the server. getSession() first renews an expired sign-in over the network,
 * which can take a long time (or fail) on a slow connection; this lets the app
 * open on what it already knows meanwhile.
 */
export async function savedSession(): Promise<Session | null> {
  if (!url || Platform.OS === 'web') return null;
  try {
    const key = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
    const raw = await AsyncStorage.getItem(key);
    const saved = raw ? (JSON.parse(raw) as Session) : null;
    return saved?.access_token && saved.user ? saved : null;
  } catch {
    return null;
  }
}

/** The client, for code that only runs once someone is signed in. */
export function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not set up. Add the keys to apps/mobile/.env.local.');
  return supabase;
}
