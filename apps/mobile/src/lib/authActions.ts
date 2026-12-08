import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { requireSupabase } from './supabase';

/** Light check before asking Supabase to send a code. */
export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Keeps only the digits of a typed code (people paste "123 456"). */
export function cleanCode(code: string): string {
  return code.replace(/\D/g, '').slice(0, 10);
}

/**
 * Emails a one-time code. Works the same on phones and TVs, where typing a
 * password with a remote is painful. New emails get an account.
 */
export async function sendEmailCode(email: string) {
  const { error } = await requireSupabase().auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function verifyEmailCode(email: string, code: string) {
  const { error } = await requireSupabase().auth.verifyOtp({
    email: email.trim(),
    token: cleanCode(code),
    type: 'email',
  });
  if (error) throw error;
}

/** Sign in with Apple is offered on iPhone and iPad only. */
export async function appleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios' || Platform.isTV) return false;
  return AppleAuthentication.isAvailableAsync();
}

export async function signInWithApple(): Promise<'done' | 'cancelled'> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error('Apple did not return an identity token');
    const { error } = await requireSupabase().auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
    });
    if (error) throw error;
    return 'done';
  } catch (err) {
    if ((err as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw err;
  }
}

/** Google sign-in runs in the system browser and returns to couchclub://auth-callback. */
export const googleSignInAvailable = () => !Platform.isTV;

export async function signInWithGoogle(): Promise<'done' | 'cancelled'> {
  const supabase = requireSupabase();
  if (Platform.OS === 'web') {
    // On the web the whole page goes to Google and comes back to /auth-callback,
    // where the Supabase client picks up the code from the address bar.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: new URL('auth-callback', webBase()).toString() },
    });
    if (error) throw error;
    return 'done';
  }
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return 'cancelled';

  const { queryParams } = Linking.parse(result.url);
  const authError = queryParams?.error_description ?? queryParams?.error;
  if (authError) throw new Error(String(authError));
  const code = queryParams?.code;
  if (typeof code !== 'string') throw new Error('Google sign-in did not return a code');
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  return 'done';
}

export async function signOut() {
  const { error } = await requireSupabase().auth.signOut();
  if (error) throw error;
}

/** The site's root on the web, including the folder it is served from (like /couch-club-/). */
function webBase(): string {
  const base = process.env.EXPO_BASE_URL ?? '';
  return `${window.location.origin}${base.replace(/\/$/, '')}/`;
}
