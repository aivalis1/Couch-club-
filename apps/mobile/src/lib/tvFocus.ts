import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * Remembers what the TV remote was last on, so a screen can put it back
 * there when you come back to it (the native focus guide doesn't reliably).
 */
type Focusable = { requestTVFocus?: () => void };
let last: Focusable | null = null;

export const lastTVFocus = () => last;

/**
 * For a pressable: returns a ref to put on it and a function to call from its
 * onFocus. Elsewhere than a TV both do nothing.
 */
export function useTVFocusMemory() {
  const ref = useRef<Focusable | null>(null);
  const setRef = useCallback((node: unknown) => {
    ref.current = node as Focusable | null;
  }, []);
  const noteFocus = useCallback(() => {
    if (Platform.isTV && ref.current) last = ref.current;
  }, []);
  return { setRef, noteFocus };
}
