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

/** The link to send people to: the website when running on the web, the app's page otherwise. */
export function appLink(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const base = process.env.EXPO_BASE_URL ?? '';
    return `${window.location.origin}${base.replace(/\/$/, '')}/`;
  }
  return 'https://couchclub.app';
}
