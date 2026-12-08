import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useProfile } from '@/lib/profileApi';
import { colors, spacing, themed } from '@/lib/theme';
import { Avatar } from './Avatar';
import { LogoMark } from './Logo';

const isTV = Platform.isTV;

/** A tab's big title, with the person's photo on the right to open their profile. */
export function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  const profile = useProfile();
  return (
    <View style={styles.bar}>
      <View style={styles.left}>
        <LogoMark size={isTV ? 52 : 36} />
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <View style={styles.right}>
        {right}
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.push('/profile')} hitSlop={8}>
          <Avatar name={profile.data?.displayName ?? 'You'} url={profile.data?.avatarUrl} size={isTV ? 52 : 34} />
        </Pressable>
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
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  title: { color: colors.text, fontSize: isTV ? 44 : 31, fontWeight: '900', letterSpacing: -0.5 },
  left: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
}));
