import AsyncStorage from '@react-native-async-storage/async-storage';

/** How long after signing in the app may still ask. */
const JUST_SIGNED_IN_MS = 15 * 60 * 1000;

const key = (userId: string) => `couchclub.askedSocials.${userId}`;

/**
 * Whether to offer linking social accounts: right after signing in, to someone
 * who has a name (that's asked first) and no accounts yet.
 */
export function shouldAskSocials(p: { hasName: boolean; socials: object; lastSignInAt?: string; now?: number }): boolean {
  if (!p.hasName || Object.keys(p.socials).length || !p.lastSignInAt) return false;
  // A phone's clock can be a little behind the server's, so a sign-in just "ahead" counts.
  return Math.abs((p.now ?? Date.now()) - Date.parse(p.lastSignInAt)) < JUST_SIGNED_IN_MS;
}

/** True the first time for each person on this device, so skipping it is final. */
export async function firstAskSocials(userId: string): Promise<boolean> {
  try {
    if (await AsyncStorage.getItem(key(userId))) return false;
    await AsyncStorage.setItem(key(userId), '1');
    return true;
  } catch {
    return false;
  }
}
