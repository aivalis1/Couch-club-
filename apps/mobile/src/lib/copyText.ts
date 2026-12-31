import { Platform, Share, TurboModuleRegistry, type TurboModule } from 'react-native';

interface NativeClipboard extends TurboModule {
  setString: (text: string) => void;
}

/**
 * Puts text on the clipboard in one tap. Phones use the clipboard module that
 * is already inside React Native, so it reaches people in an over-the-air
 * update, with no new iPhone app. If a build ever lacks it, the share sheet
 * opens with its own Copy. Returns true once the text is on the clipboard, and
 * throws if it can't be copied.
 */
export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const clipboard = TurboModuleRegistry.get<NativeClipboard>('Clipboard');
  if (clipboard) {
    clipboard.setString(text);
    return true;
  }
  await Share.share({ message: text });
  return false;
}
