import { Platform } from 'react-native';

/**
 * On the website, someone who opens a shared link (like /title?kind=show&id=1),
 * or a TV's sign-in QR code (/link-tv?code=K7Q4MDX2), before signing in lands
 * back on it once they sign in.
 */
const KEY = 'couchclub.returnTo';

/** Only shared title pages and TV sign-in links are remembered, and only as a path on this site. */
export function shareablePath(path: string): string | null {
  if (/^\/link-tv\?code=[A-Za-z0-9]{1,12}$/.test(path)) return path;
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
