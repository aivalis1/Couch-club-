import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors, themed } from '@/lib/theme';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

/** A round profile photo, or the person's initials on a coloured circle. */
export function Avatar({ name, url, size = 36 }: { name: string; url?: string | null; size?: number }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <Image source={url} style={[styles.base, box]} contentFit="cover" accessibilityLabel={`${name}'s photo`} />;
  return (
    <View style={[styles.base, styles.fallback, box]} accessibilityLabel={name}>
      <Text style={[styles.initials, { fontSize: size * 0.4 }]}>{initials(name)}</Text>
    </View>
  );
}

const styles = themed(() => ({
  base: { backgroundColor: colors.surfaceRaised },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1F6B5E',
  },
  initials: { color: '#FFFFFF', fontWeight: '800' },
}));
