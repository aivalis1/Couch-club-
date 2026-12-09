import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, themed } from '@/lib/theme';
import { FocusButton } from './FocusButton';
import { bigScreen, pageColumn, realTV } from '@/lib/layout';

const isTV = bigScreen;

/** Back button, title and optional actions for screens below the home board. */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      {/* The remote's Back/Menu button also goes back on TV. */}
      <FocusButton
        label="‹ Back"
        variant="ghost"
        size="small"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <View style={styles.titles}>
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = themed(() => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: isTV ? spacing.xl : spacing.sm,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    ...pageColumn,
  },
  titles: { flex: 1 },
  title: { color: colors.text, fontSize: isTV ? 40 : 22, fontWeight: '800' },
  subtitle: { color: colors.textMuted, fontSize: isTV ? 20 : 13 },
  right: { flexDirection: 'row', gap: spacing.sm },
}));
