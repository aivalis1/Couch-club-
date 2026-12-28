import { useCallback, useEffect, useRef } from 'react';
import * as RN from 'react-native';
import { Platform } from 'react-native';

export interface RemoteEvent {
  eventType: string;
  eventKeyAction?: number;
}

/** Which way a remote event moves up or down, if it does. A press or a swipe on the Siri Remote both count. */
export function upDownOf(e: RemoteEvent, os: string): 1 | -1 | undefined {
  // Android reports a press twice: when the button goes down (0) and when it comes up (1).
  if (os === 'android' && e.eventKeyAction === 1) return undefined;
  if (e.eventType === 'down' || e.eventType === 'swipeUp') return 1;
  if (e.eventType === 'up' || e.eventType === 'swipeDown') return -1;
  return undefined;
}

/** A swipe can also arrive as a press; anything this soon after a move is the same gesture. */
const SAME_GESTURE_MS = 300;

// React Native for TV's hook; the website has none and gets the arrow keys below.
const useNativeRemote = (Platform.OS !== 'web' && Platform.isTV ? RN.useTVEventHandler : () => {}) as (handler: (e: RemoteEvent) => void) => void;

/** Calls onMove with 1 for down and -1 for up, for screens that turn pages with the remote. */
export function useRemoteUpDown(onMove: (by: 1 | -1) => void, enabled: boolean) {
  const latest = useRef({ onMove, enabled });
  useEffect(() => {
    latest.current = { onMove, enabled };
  });
  const last = useRef(0);
  const handle = useCallback((by: 1 | -1 | undefined) => {
    const now = Date.now();
    if (!by || !latest.current.enabled || now - last.current < SAME_GESTURE_MS) return;
    last.current = now;
    latest.current.onMove(by);
  }, []);
  useNativeRemote(useCallback((e: RemoteEvent) => handle(upDownOf(e, Platform.OS)), [handle]));
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => handle(e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : undefined);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handle]);
}
