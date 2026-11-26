import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { BoardTitle } from '@/lib/board';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;
export const POSTER_WIDTH = isTV ? 200 : 120;
const POSTER_HEIGHT = POSTER_WIDTH * 1.5;

interface Props {
  title: BoardTitle;
  onPress?: (title: BoardTitle) => void;
}

/** A poster tile. On TV it grows and outlines when the remote focuses it. */
export function Poster({ title, onPress }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title.year ? `${title.name}, ${title.year}` : title.name}
      onPress={() => onPress?.(title)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.tile, focused && styles.focused]}
    >
      {title.posterUrl ? (
        <Image source={title.posterUrl} style={styles.image} contentFit="cover" transition={150} />
      ) : (
        <View style={[styles.image, styles.placeholder]}>
          <Text style={styles.placeholderText} numberOfLines={4}>
            {title.name}
          </Text>
        </View>
      )}
      {title.newEpisodeAt ? <Text style={styles.badge}>NEW</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: POSTER_WIDTH,
    marginRight: spacing.md,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  focused: {
    borderColor: colors.focus,
    transform: [{ scale: 1.08 }],
  },
  image: {
    width: '100%',
    height: POSTER_HEIGHT,
    borderRadius: 6,
  },
  placeholder: {
    backgroundColor: colors.surface,
    justifyContent: 'flex-end',
    padding: spacing.sm,
  },
  placeholderText: {
    color: colors.text,
    fontSize: isTV ? 20 : 13,
    fontWeight: '600',
  },
  badge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.accent,
    color: colors.background,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
});
