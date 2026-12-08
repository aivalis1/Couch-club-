import { Linking } from 'react-native';

/** Opens the first link that works: an app's own link fails when the app isn't installed, so the next one (its site) opens instead. */
export async function openFirst(urls: string[]) {
  for (const url of urls) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // Try the next one.
    }
  }
}
