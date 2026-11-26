import { Platform, StyleSheet, Text, View } from 'react-native';

import type { BoardTitle } from '@/lib/board';
import { colors, spacing } from '@/lib/theme';

/** The "Up next" banner at the top of the home board. */
export function UpNextHero({ title }: { title: BoardTitle }) {
  return (
    <View style={styles.hero} accessibilityRole="header">
      <Text style={styles.eyebrow}>{title.newEpisodeAt ? 'New episode · Up next' : 'Up next'}</Text>
      <Text style={styles.name}>{title.name}</Text>
      {title.year ? <Text style={styles.meta}>{title.year}</Text> : null}
    </View>
  );
}

const isTV = Platform.isTV;
const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.surface,
    margin: spacing.md,
    padding: isTV ? spacing.xl : spacing.lg,
    borderRadius: 12,
    minHeight: isTV ? 280 : 160,
    justifyContent: 'flex-end',
  },
  eyebrow: { color: colors.accent, fontSize: isTV ? 22 : 13, fontWeight: '700', marginBottom: spacing.xs },
  name: { color: colors.text, fontSize: isTV ? 48 : 28, fontWeight: '800' },
  meta: { color: colors.textMuted, fontSize: isTV ? 22 : 14, marginTop: spacing.xs },
});
