import { useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { SHARE_URL } from './shareOut';
import { drawPage, pictureImages, type Picture } from './sharePicture';

// Not part of the Apple TV app, which shows a QR code instead.
const { WebView } = (Platform.isTV ? {} : require('react-native-webview')) as typeof import('react-native-webview');

const TIMEOUT_MS = 6000;

/** Downloads an image as a data address, so the canvas is allowed to read it back. */
async function inline(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Draws the picture in a web view nobody sees. Put `element` on the screen; it is empty until there's something to draw. */
export function useMakePicture(): { make: (picture: Picture, note?: string) => Promise<string>; element: ReactNode } {
  const [html, setHtml] = useState<string | null>(null);
  const finish = useRef<((uri: string) => void) | undefined>(undefined);

  const make = async (picture: Picture, note?: string) => {
    const images: Record<string, string> = {};
    // One that can't be downloaded is left out, and drawn as a letter.
    await Promise.all(pictureImages(picture).map(async (u) => void (images[u] = await inline(u).catch(() => 'data:,'))));
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => finish.current?.('No answer in time'), TIMEOUT_MS);
      finish.current = (uri) => {
        clearTimeout(timer);
        finish.current = undefined;
        setHtml(null);
        if (uri.startsWith('data:image/')) resolve(uri);
        else reject(new Error(uri || 'Empty picture'));
      };
      setHtml(drawPage(picture, note?.trim() ?? '', images));
    });
  };

  const element = html ? (
    <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} pointerEvents="none" accessibilityElementsHidden>
      <WebView source={{ html }} originWhitelist={['*']} onMessage={(e) => finish.current?.(e.nativeEvent.data)} onError={(e) => finish.current?.(`Page error: ${e.nativeEvent.description}`)} onContentProcessDidTerminate={() => finish.current?.('Page stopped')} />
    </View>
  ) : null;
  return { make, element };
}

/** Saves the picture as a file for the share sheet: Instagram and TikTok are offered for a picture file. */
export async function pictureFile(dataUri: string): Promise<string> {
  try {
    // Loaded here, so an app without it still opens.
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = new File(Paths.cache, 'couch-club.jpg');
    await file.write(dataUri.slice(dataUri.indexOf(',') + 1), { encoding: 'base64' });
    return file.uri;
  } catch {
    return dataUri;
  }
}

/** Downloads the preview picture of a shared link, for when the tall one can't be drawn here. */
export async function cardFile(link: string): Promise<string> {
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const of = encodeURIComponent(link.slice(SHARE_URL.length));
  const file = await File.downloadFileAsync(`${SHARE_URL}/card.jpg?of=${of}`, new File(Paths.cache, 'couch-club-card.jpg'), { idempotent: true });
  return file.uri;
}
