import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';

import { useProfile } from '@/lib/profileApi';
import { colors, spacing, themed } from '@/lib/theme';
import { Avatar } from './Avatar';
import { LogoMark } from './Logo';
import { bigScreen, feedColumn, pageColumn, realTV, siteLayout } from '@/lib/layout';

const isTV = bigScreen;

/** A tab's big title, with the person's photo on the right to open their profile. */
/** `narrow` lines the header up with the Friends feed column instead of the page column. */
export function TabHeader({ title, right, narrow }: { title: string; right?: ReactNode; narrow?: boolean }) {
  const profile = useProfile();
  return (
    <View style={[styles.bar, narrow && feedColumn]}>
      <View>
        {/* In a browser the top menu already carries the logo and your photo. */}
        {!siteLayout ? (
          <View style={styles.left}>
            <LogoMark size={isTV ? 36 : 22} />
            <Text style={styles.brand}>Couch Club</Text>
          </View>
        ) : null}
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <View style={styles.right}>
        {right}
        {!siteLayout ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.push('/profile')} hitSlop={8}>
            <Avatar name={profile.data?.displayName ?? 'You'} url={profile.data?.avatarUrl} size={isTV ? 52 : 34} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: isTV ? spacing.xl : spacing.md,
    paddingTop: siteLayout ? spacing.lg : spacing.sm,
    ...pageColumn,
    paddingBottom: spacing.sm,
  },
  title: { color: colors.text, fontSize: isTV ? 44 : 31, fontWeight: '900', letterSpacing: -0.5, marginTop: 2 },
  left: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brand: { color: colors.textMuted, fontSize: isTV ? 20 : 13, fontWeight: '800', letterSpacing: 0.3 },
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
}));
