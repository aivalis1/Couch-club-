import { Image } from 'expo-image';

import { SHARE_URL } from './shareOut';

const DRAWN_BY = 'https://slegoyrcqcrnvrvtpdhd.supabase.co/functions/v1/share-card/couch-club.jpg';

/** The tall picture of a shared link, for stories, and the wide one its previews use. */
export function linkPictures(link: string): { tall: string; wide: string } {
  const of = encodeURIComponent(link.slice(SHARE_URL.length));
  return { tall: `${DRAWN_BY}?card=${of}&shape=tall`, wide: `${SHARE_URL}/card.jpg?of=${of}` };
}

/**
 * A picture as a file for the share menu: Instagram and TikTok are only offered
 * for a file. It's the copy already on the screen, since the phone keeps that
 * one anyway, or a fresh download if the phone has let it go.
 */
export async function pictureFile(url: string): Promise<string> {
  const kept = await Image.prefetch(url, 'disk')
    .then(() => Image.getCachePathAsync(url))
    .catch(() => null);
  if (kept) return kept.startsWith('file:') ? kept : `file://${kept}`;
  // Loaded here, so an app without it still opens.
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const file = await File.downloadFileAsync(url, new File(Paths.cache, 'couch-club.jpg'), { idempotent: true });
  return file.uri;
}
