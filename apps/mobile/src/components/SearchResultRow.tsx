import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { posterUrl, type SearchResult } from '@/lib/catalog';
import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;
const THUMB_W = isTV ? 96 : 56;

export const kindLabel = (kind: SearchResult['kind']) => (kind === 'movie' ? 'Film' : 'Series');

interface Props {
  result: SearchResult;
  /** Right-hand action text, such as "Add" or "Added". */
  action: string;
  actionTone?: 'accent' | 'muted' | 'error';
  disabled?: boolean;
  onPress: () => void;
}

/** One search hit: poster, name, year and type, and what pressing it does. */
export function SearchResultRow({ result, action, actionTone = 'accent', disabled, onPress }: Props) {
  const [focused, setFocused] = useState(false);
  const thumb = posterUrl(result.posterPath, 'w185');
  const meta = [result.year, kindLabel(result.kind)].filter(Boolean).join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${result.name}, ${meta}. ${action}`}
      // On a TV it stays selectable when done, so the remote isn't dropped (and thrown to the top of the page).
      disabled={realTV ? false : disabled}
      onPress={() => {
        if (!disabled) onPress();
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.row, (focused || pressed) && styles.focused, realTV && focused && styles.focusedTV]}
      {...(realTV ? ({ scrollSnapAlign: 'center' } as object) : {})}
    >
      {thumb ? (
        <Image source={thumb} style={styles.thumb} contentFit="cover" transition={100} />
      ) : (
        <View style={[styles.thumb, styles.noThumb]} />
      )}
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={2}>
          {result.name}
        </Text>
        <Text style={styles.meta}>{meta}</Text>
        {result.overview && isTV ? (
          <Text style={styles.overview} numberOfLines={2}>
            {result.overview}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.action, actionTone === 'muted' && styles.muted, actionTone === 'error' && styles.error]}>
        {action}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: 'transparent',
    marginBottom: spacing.xs,
  },
  focused: { borderColor: colors.focus, backgroundColor: colors.surface },
  // On a TV: a thick white frame, a lighter card and a lift, easy to spot from the couch.
  focusedTV: { borderWidth: 5, backgroundColor: colors.surfaceRaised, transform: [{ scale: 1.03 }], shadowColor: colors.focus, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
  thumb: { width: THUMB_W, height: THUMB_W * 1.5, borderRadius: 6 },
  noThumb: { backgroundColor: colors.surfaceRaised },
  text: { flex: 1 },
  name: { color: colors.text, fontSize: isTV ? 26 : 16, fontWeight: '700' },
  meta: { color: colors.textMuted, fontSize: isTV ? 20 : 13, marginTop: 2 },
  overview: { color: colors.textMuted, fontSize: 18, marginTop: spacing.xs },
  action: { color: colors.accent, fontSize: isTV ? 22 : 15, fontWeight: '700' },
  muted: { color: colors.textMuted },
  error: { color: colors.danger },
}));
