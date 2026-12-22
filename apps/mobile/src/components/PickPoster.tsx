import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, depth, spacing, themed } from '@/lib/theme';
import { pickPoster, type PickTitle } from '@/lib/watch';
import { bigScreen, realTV } from '@/lib/layout';
import { useTVFocusMemory } from '@/lib/tvFocus';

const isTV = bigScreen;
export const PICK_WIDTH = isTV ? 200 : 112;

interface Props {
  title: PickTitle;
  onPress: () => void;
  width?: number;
  /** A tick in the corner, for pickers. */
  ticked?: boolean;
  showName?: boolean;
  /** Takes the remote's focus when it appears (TV). */
  preferFocus?: boolean;
}

/** A poster for a TMDB title. Falls back to the name on a plain card. */
export function PickPoster({ title, onPress, width = PICK_WIDTH, ticked, showName, preferFocus }: Props) {
  const [focused, setFocused] = useState(false);
  const memory = useTVFocusMemory();
  const uri = pickPoster(title, isTV ? 'w342' : 'w185');
  const height = width * 1.5;
  return (
    <Pressable
      ref={memory.setRef}
      accessibilityRole="button"
      accessibilityLabel={[title.name, title.year].filter(Boolean).join(', ')}
      accessibilityState={ticked === undefined ? undefined : { checked: ticked }}
      onPress={onPress}
      onFocus={() => {
        setFocused(true);
        memory.noteFocus();
      }}
      onBlur={() => setFocused(false)}
      hasTVPreferredFocus={preferFocus}
      {...({ dataSet: preferFocus ? { tvPreferred: 'true' } : undefined } as object)}
      {...(realTV ? ({ scrollSnapAlign: 'center' } as object) : {})}
      style={[styles.tile, { width }, focused && styles.focused]}
    >
      {uri ? (
        <Image source={uri} style={[styles.image, { height }, ticked && styles.tickedImage]} contentFit="cover" transition={150} />
      ) : (
        <View style={[styles.image, styles.placeholder, { height }]}>
          <Text style={styles.placeholderText} numberOfLines={4}>
            {title.name}
          </Text>
        </View>
      )}
      {ticked !== undefined ? (
        <View style={[styles.tick, ticked && styles.tickOn]}>
          <Text style={styles.tickText}>{ticked ? '✓' : ''}</Text>
        </View>
      ) : null}
      {showName ? (
        <Text style={styles.name} numberOfLines={2}>
          {title.name}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = themed(() => ({
  tile: { borderRadius: 12, borderWidth: 3, borderColor: 'transparent', ...depth.poster },
  focused: { borderColor: colors.focus, borderWidth: isTV ? 5 : 3, transform: [{ scale: 1.08 }], shadowColor: colors.focus, shadowOpacity: 0.8, shadowRadius: 24 },
  // A hairline of light round the edge makes dark posters stand off the page.
  image: { width: '100%', borderRadius: 9, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.scheme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)' },
  tickedImage: { opacity: 0.85 },
  placeholder: { justifyContent: 'flex-end', padding: spacing.sm },
  placeholderText: { color: colors.text, fontSize: isTV ? 20 : 13, fontWeight: '600' },
  tick: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.text,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  tickText: { color: colors.onAccent, fontWeight: '900', fontSize: 14 },
  name: { color: colors.text, fontSize: isTV ? 18 : 12, fontWeight: '600', marginTop: 6 },
}));
