import { Linking, Platform } from 'react-native';

/** Opens the first link that works: an app's own link fails when the app isn't installed, so the next one (its site) opens instead. */
export async function openFirst(urls: string[]): Promise<boolean> {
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
