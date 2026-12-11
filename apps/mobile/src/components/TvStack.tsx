import { createStandardRouterNavigator, StackRouter, type NavigatorContentProps } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler, StyleSheet, TVEventControl, View } from 'react-native';

import { colors } from '@/lib/theme';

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
      {state.routes.slice(0, state.index + 1).map((route, i) => {
        const top = i === state.index;
        return (
          <View
            key={route.key}
            style={[styles.fill, styles.screen, !top && styles.hidden]}
            pointerEvents={top ? 'auto' : 'none'}
          >
            {descriptors[route.key].render()}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  screen: { backgroundColor: colors.background },
  // Screens under the top one stay mounted (so going back keeps their place)
  // but out of sight and out of the remote's focus.
  hidden: { display: 'none' },
});

export const TvStack = createStandardRouterNavigator(TvStackContent, StackRouter);
