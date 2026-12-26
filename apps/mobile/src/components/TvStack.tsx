import { createStandardRouterNavigator, StackRouter, type NavigatorContentProps } from 'expo-router';
import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { BackHandler, StyleSheet, TVEventControl, View } from 'react-native';

import { colors } from '@/lib/theme';
import { lastTVFocus, tvFocusMoves } from '@/lib/tvFocus';
import { FocusGuide } from '@/components/FocusGuide';

type TvStackOptions = {
  presentation?: string;
  animation?: string;
  headerShown?: boolean;
  contentStyle?: object;
};

/**
 * A plain stack for the Apple TV. The native screen stack (react-native-screens)
 * closes the app on tvOS, so on the TV each screen is an ordinary View laid
 * over the one before it. The remote's Menu button goes back, and on the first
 * screen it leaves the app as usual.
 */
function TvStackContent({ state, descriptors, actions }: NavigatorContentProps<TvStackOptions>) {
  const canGoBack = state.index > 0;

  useEffect(() => {
    if (!canGoBack) return;
    TVEventControl?.enableTVMenuKey?.();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      actions.back();
      return true;
    });
    return () => {
      sub.remove();
      TVEventControl?.disableTVMenuKey?.();
    };
  }, [canGoBack, actions]);

  return (
    <View style={styles.fill}>
      {state.routes.slice(0, state.index + 1).map((route, i) => (
        <TvScreen key={route.key} top={i === state.index}>
          {descriptors[route.key].render()}
        </TvScreen>
      ))}
    </View>
  );
}

/**
 * One screen of the stack. Screens under the top one stay fully mounted, so
 * their scroll position is kept, but are invisible and can't take focus. When a
 * screen comes back on top, the remote lands on whatever it was last on there
 * (the focus guide remembers it), so going back returns you to the same row.
 */
// The TV focus guide takes a ref (it carries requestTVFocus); its types don't say so.
const Guide = FocusGuide as unknown as ComponentType<Record<string, unknown>>;

function TvScreen({ top, children }: { top: boolean; children: ReactNode }) {
  const guide = useRef<View & { requestTVFocus?: () => void }>(null);
  const wasTop = useRef(top);
  // What the remote was on here when another screen opened on top.
  const placeHere = useRef<ReturnType<typeof lastTVFocus>>(null);

  // A screen that has just opened takes the remote. Unless one of its own
  // buttons asked for it (preferFocus), nothing on it would otherwise be
  // selected: the remote stayed on the now hidden screen underneath, so
  // nothing was highlighted and no button on the remote did anything.
  useEffect(() => {
    if (!top) return;
    const before = tvFocusMoves();
    const t = setTimeout(() => {
      if (tvFocusMoves() === before) guide.current?.requestTVFocus?.();
    }, 250);
    return () => clearTimeout(t);
    // Only when the screen first opens; coming back is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!top && wasTop.current) placeHere.current = lastTVFocus();
    if (top && !wasTop.current) {
      // Let the screen that was closed go first, then put the focus back on
      // the very tile or button it was on, so Home stays at the same row.
      const t = setTimeout(() => {
        const place = placeHere.current;
        if (place?.requestTVFocus) place.requestTVFocus();
        else guide.current?.requestTVFocus?.();
      }, 0);
      wasTop.current = top;
      return () => clearTimeout(t);
    }
    wasTop.current = top;
  }, [top]);
  return (
    <Guide
      ref={guide}
      // Only the top screen is a focus area. A hidden screen's focus area still
      // covered the whole TV and could pull the remote back underneath.
      autoFocus={top}
      focusable={top}
      // Marks the top screen for the Samsung TV's remote (src/lib/samsungTv.ts).
      dataSet={{ tvScreen: top ? 'top' : 'below' }}
      style={[styles.fill, styles.screen, !top && styles.hidden]}
      pointerEvents={top ? 'auto' : 'none'}
    >
      {children}
    </Guide>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  screen: { backgroundColor: colors.background },
  // Not display: none, which would throw away the screen's native views (and
  // with them its scroll position and the remote's place on it).
  hidden: { opacity: 0 },
});

export const TvStack = createStandardRouterNavigator(TvStackContent, StackRouter);
