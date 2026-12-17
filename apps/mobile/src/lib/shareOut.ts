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

/** The website page for a title. It opens the title after sign-in, and iPhones see the App Store banner. */
export function titleLink(title: { kind: string; externalId: string; name?: string; year?: number }): string {
  const q = new URLSearchParams({ kind: title.kind === 'movie' ? 'movie' : 'show', id: String(title.externalId) });
  if (title.name) q.set('name', title.name);
  if (title.year) q.set('year', String(title.year));
  return `${SITE_URL}/title?${q.toString()}`;
}

/** What friends get when a title is sent outside Couch Club: the title, and a Couch Club link to it. */
export function titleShareText(title: { kind: string; externalId: string; name: string; year?: number }): string {
  return `${title.name}${title.year ? ` (${title.year})` : ''} is worth a watch. See it on Couch Club: ${titleLink(title)}`;
}

type Shareable = { kind: string; externalId: string; name: string; year?: number };

/** A recommendation for a text or an email: an optional note from you, the title, and its link. */
export function recommendText(title: Shareable, note?: string): string {
  const said = note?.trim();
  return `${said ? `${said}\n\n` : ''}${titleShareText(title)}`;
}

/** Opens Messages with the recommendation filled in (works on iPhone, Android and Macs). */
export function smsLink(title: Shareable, note?: string): string {
  return `sms:?&body=${encodeURIComponent(recommendText(title, note))}`;
}

/** Opens a new email with a subject and the recommendation, plus where to get the app. */
export function emailLink(title: Shareable, note?: string): string {
  const subject = `Watch ${title.name}${title.year ? ` (${title.year})` : ''}`;
  const body = `${recommendText(title, note)}\n\nNew to Couch Club? It's free. Get the iPhone app: ${APP_STORE_URL}`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** The app's own link to a title, which opens it in Couch Club on a phone that has the app. */
export function appTitleLink(path: string): string {
  return `couchclub://${path.replace(/^\//, '')}`;
}
