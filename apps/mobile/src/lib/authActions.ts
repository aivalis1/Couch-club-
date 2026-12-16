import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { requireSupabase } from './supabase';
import { forgetPushToken } from './push';

// Sign in with Apple and the sign-in browser aren't part of the Apple TV app,
// so they're loaded only on phones and the web.
const AppleAuthentication = (Platform.isTV ? null : require('expo-apple-authentication')) as typeof import('expo-apple-authentication');
const WebBrowser = (Platform.isTV ? null : require('expo-web-browser')) as typeof import('expo-web-browser');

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
export async function sendEmailCode(email: string, name?: string) {
  const { error } = await requireSupabase().auth.signInWithOtp({
    email: email.trim(),
    // A new account keeps the name; the profile picks it up on first load.
    options: { shouldCreateUser: true, data: name?.trim() ? { full_name: name.trim().slice(0, 50) } : undefined },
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

/** Email and password sign-in, for phones and the website. */
export async function signInWithPassword(email: string, password: string) {
  const { error } = await requireSupabase().auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    if (/invalid login credentials/i.test(error.message)) {
      throw new Error('That email and password do not match. New here, or never set a password? Use "Create account" or "Forgot password".');
    }
    throw error;
  }
}

export const PASSWORD_MIN = 8;

export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters for your password.`;
  return null;
}

/** Sets the signed-in person's password. Setting the same one again is fine. */
export async function setPassword(password: string) {
  const { error } = await requireSupabase().auth.updateUser({ password });
  if (error && !/different from the old password/i.test(error.message)) throw error;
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
  // This phone stops getting the person's message notifications.
  await forgetPushToken().catch(() => undefined);
  const { error } = await requireSupabase().auth.signOut();
  if (error) throw error;
}

/** The site's root on the web, including the folder it is served from (like /couch-club-/). */
function webBase(): string {
  const base = process.env.EXPO_BASE_URL ?? '';
  return `${window.location.origin}${base.replace(/\/$/, '')}/`;
}
