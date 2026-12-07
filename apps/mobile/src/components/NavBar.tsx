import { type Href, router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/lib/theme';
import { FocusButton } from './FocusButton';

const isTV = Platform.isTV;

const LINKS: { label: string; href: Href }[] = [
  { label: 'Search', href: '/search' },
  { label: isTV ? 'My shelves' : 'Shelves', href: '/shelves' },
  { label: 'Account', href: '/account' },
];

/**
 * Main navigation. Phones get a top bar; TVs get the left rail from the
 * mockups, which the remote reaches by pressing left from the board.
 */
export function NavBar({ enabled }: { enabled: boolean }) {
  if (isTV) {
    return (
      <View style={styles.rail}>
        <View style={styles.railLinks}>
          {enabled
            ? LINKS.map((l) => (
                <FocusButton key={l.label} label={l.label} size="small" variant="ghost" onPress={() => router.push(l.href)} />
              ))
            : null}
        </View>
        <Text style={styles.railBrand}>COUCH CLUB</Text>
      </View>
    );
  }
  return (
    <View style={styles.bar}>
      <Text style={styles.brand} numberOfLines={1}>COUCH CLUB</Text>
      {enabled ? (
        <View style={styles.links}>
          {LINKS.map((l) => (
            <FocusButton key={l.label} label={l.label} size="small" variant="ghost" onPress={() => router.push(l.href)} style={styles.link} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs,
  },
  brand: { color: colors.accent, fontWeight: '800', letterSpacing: 2, fontSize: 14, flexShrink: 1 },
  links: { flexDirection: 'row' },
  link: { paddingHorizontal: spacing.sm },
  rail: {
    width: 220,
    backgroundColor: colors.surface,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
    justifyContent: 'space-between',
  },
  railLinks: { gap: spacing.sm, alignItems: 'stretch' },
  railBrand: { color: colors.accent, fontWeight: '800', letterSpacing: 4, fontSize: 20 },
});
