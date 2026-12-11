import { focusManager } from '@tanstack/react-query';
import { AppState, Platform, type AppStateStatus } from 'react-native';

/**
 * Tells React Query when the app comes back to the front on a phone or TV,
 * so friends, the feed and requests reload instead of showing what was
 * loaded when the app was first opened. Browsers already do this on their own.
 */
export function watchAppFocus() {
  if (Platform.OS === 'web') return;
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (status: AppStateStatus) => setFocused(status === 'active'));
    return () => sub.remove();
  });
}
