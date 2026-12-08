import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen } from '@/lib/layout';

/**
 * Data-source credit required by TMDB's free API terms. Where-to-watch data
 * comes from JustWatch through TMDB, so JustWatch is credited too.
 */
export function Attribution() {
  return (
    <View style={styles.box} accessibilityRole="text">
      <Text style={styles.text}>
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </Text>
      <Text style={styles.text}>Streaming availability data provided by JustWatch.</Text>
    </View>
  );
}

const styles = themed(() => ({
  box: { paddingHorizontal: spacing.md, paddingVertical: spacing.lg },
  text: { color: colors.textMuted, fontSize: bigScreen ? 18 : 12, marginBottom: spacing.xs },
}));
