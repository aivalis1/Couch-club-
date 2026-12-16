import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { TV_ZOOM, realTV } from '@/lib/layout';

/**
 * Draws the whole app larger on a TV: the app lays out on a smaller canvas
 * (the screen divided by TV_ZOOM), which is then scaled up to fill the screen.
 * useScreen() gives screens the canvas size. Elsewhere it changes nothing.
 */
export function TvScale({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  if (!realTV) return <>{children}</>;
  const w = width / TV_ZOOM;
  const h = height / TV_ZOOM;
  return (
    <View style={styles.screen}>
      <View style={{ width: w, height: h, transform: [{ translateX: (width - w) / 2 }, { translateY: (height - h) / 2 }, { scale: TV_ZOOM }] }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, overflow: 'hidden' } });
