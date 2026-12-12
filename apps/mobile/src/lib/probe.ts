import AsyncStorage from '@react-native-async-storage/async-storage';

/** On in the Apple TV test build only: records how far startup got, so a crash can be traced. */
export const probeOn = process.env.EXPO_PUBLIC_TV_PROBE === '1';

const KEY = 'couchclub-probe-steps';
let steps: string[] = [];

/** Notes a startup step. Saved right away, so the next launch can show the last step reached. */
export function mark(step: string): Promise<void> {
  if (!probeOn) return Promise.resolve();
  steps = [...steps, step].slice(-12);
  return AsyncStorage.setItem(KEY, JSON.stringify(steps)).catch(() => {});
}

/** The steps the previous launch reached, then clears them for this launch. */
export async function previousSteps(): Promise<string[]> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as string[];
    steps = [];
    await AsyncStorage.removeItem(KEY);
    return saved;
  } catch {
    return [];
  }
}

const seen = new Set<string>();
/** Like mark, but only the first time this step is reached. */
export function markOnce(step: string): void {
  if (!probeOn || seen.has(step)) return;
  seen.add(step);
  void mark(step);
}
