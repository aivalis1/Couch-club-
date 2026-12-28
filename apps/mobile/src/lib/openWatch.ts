import { Linking, Platform } from 'react-native';

import { samsungTV, openSamsungApp } from '@/lib/samsungTv';
import { androidTV, realTV } from '@/lib/layout';
import { SERVICES } from '@/lib/watch';

/** The streaming service a link belongs to, by its web address or app link. */
function serviceOf(urls: string[]) {
  const host = (u: string) => u.match(/^[a-z][\w+.-]*:\/\/(?:www\.|play\.)?([^/?#]+)/i)?.[1]?.toLowerCase();
  for (const url of urls) {
    if (/youtube\.com\/watch|^youtube:|^vnd\.youtube:/.test(url)) return SERVICES.find((s) => s.id === 'youtube');
    const h = host(url);
    const hit = h && SERVICES.find((s) => [s.app, s.search].some((x) => x && host(x) === h));
    if (hit) return hit;
  }
  return undefined;
}

/** Opens the first link that works: an app's own link fails when the app isn't installed, so the next one (its site) opens instead. */
export async function openFirst(urls: string[]): Promise<boolean> {
  if (samsungTV) {
    // A Samsung TV opens the service's own app.
    const service = serviceOf(urls);
    return service ? openSamsungApp(service.id, service.name) : false;
  }
  if (Platform.OS === 'web') {
    // Browsers can't tell whether an app link worked, so open the service's website.
    const web = urls.find((u) => /^https?:/i.test(u));
    if (web) window.open(web, '_blank', 'noopener');
    return !!web;
  }
  // A TV has no web browser: only links an installed app claims will open.
  const tries = Platform.isTV ? urls.filter((u) => !/google\.com\/search/.test(u)) : urls;
  for (const url of tries) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // Try the next one.
    }
  }
  return false;
}

/** Plays a trailer on YouTube: in its app on a TV, which has no browser. */
export function openTrailer(key: string): Promise<boolean> {
  const web = `https://www.youtube.com/watch?v=${key}`;
  if (androidTV) return openFirst([`vnd.youtube:${key}`, web]);
  return openFirst([realTV ? `youtube://www.youtube.com/watch?v=${key}` : web]);
}
