import { Linking, Platform } from 'react-native';

/** Opens the first link that works: an app's own link fails when the app isn't installed, so the next one (its site) opens instead. */
export async function openFirst(urls: string[]) {
  if (Platform.OS === 'web') {
    // Browsers can't tell whether an app link worked, so open the service's website.
    const web = urls.find((u) => /^https?:/i.test(u));
    if (web) window.open(web, '_blank', 'noopener');
    return;
  }
  for (const url of urls) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // Try the next one.
    }
  }
}
