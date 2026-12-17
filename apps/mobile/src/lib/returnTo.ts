import { Platform } from 'react-native';

/**
 * On the website, someone who opens a shared link (like /title?kind=show&id=1)
 * before signing in lands back on it once they sign in.
 */
const KEY = 'couchclub.returnTo';

/** Only shared title pages are remembered, and only as a path on this site. */
export function shareablePath(path: string): string | null {
  return /^\/title\?[\w%=&.+-]*$/.test(path) ? path : null;
}

export function rememberReturnTo(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const path = shareablePath(window.location.pathname + window.location.search);
  try {
    if (path) window.sessionStorage.setItem(KEY, path);
  } catch {}
}

export function takeReturnTo(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const path = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return path ? shareablePath(path) : null;
  } catch {
    return null;
  }
}

/**
 * The shared title waiting behind sign-in, if any, so the sign-in screen can
 * say what was shared and offer to open it in the app instead.
 */
export function pendingSharedTitle(): { path: string; name?: string } | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const path = shareablePath(window.sessionStorage.getItem(KEY) ?? '');
    if (!path) return null;
    const name = new URLSearchParams(path.split('?')[1] ?? '').get('name') ?? undefined;
    return { path, name: name?.slice(0, 120) };
  } catch {
    return null;
  }
}
