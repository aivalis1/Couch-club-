import { Platform, Share } from 'react-native';

/**
 * Shares text outside the app. Phones use the share sheet; browsers use theirs
 * when they have one, and otherwise copy the text so it can be pasted.
 * Returns 'copied' when the text went to the clipboard.
 */
export async function shareOut(message: string): Promise<'shared' | 'copied' | 'failed'> {
  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return 'shared';
  }
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav?.share) {
    try {
      await nav.share({ text: message });
      return 'shared';
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'shared';
    }
  }
  try {
    await nav?.clipboard.writeText(message);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** The Couch Club website, which opens on any phone or computer. */
export const SITE_URL = 'https://couchclubtv.com';

/** The iPhone app on the App Store. */
export const APP_STORE_URL = 'https://apps.apple.com/app/couch-club-tv-friends/id6845072300';

/** The website link: this site when running on the web, the Couch Club website otherwise. */
export function appLink(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const base = process.env.EXPO_BASE_URL ?? '';
    return `${window.location.origin}${base.replace(/\/$/, '')}/`;
  }
  return `${SITE_URL}/`;
}

/** The invite friends get: the App Store first, and the website for anyone not on an iPhone. */
export function inviteText(): string {
  return `Join me on Couch Club so we can share what we are watching. Get the iPhone app: ${APP_STORE_URL} or use it on the web: ${appLink()}`;
}
