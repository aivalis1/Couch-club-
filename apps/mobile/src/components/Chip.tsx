import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';
import { useTVFocusMemory } from '@/lib/tvFocus';

const isTV = bigScreen;

/** A pill that can be on or off: category filters, services, row categories. */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  const memory = useTVFocusMemory();
  return (
    <Pressable
      ref={memory.setRef}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      onFocus={() => {
        setFocused(true);
        memory.noteFocus();
      }}
      onBlur={() => setFocused(false)}
      style={[styles.chip, on && styles.on, focused && styles.focused]}
    >
      <Text style={[styles.label, on && styles.onLabel]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  // Frosted pills; the one that's on turns solid.
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
    paddingHorizontal: isTV ? spacing.lg : 18,
    paddingVertical: isTV ? spacing.sm : 10,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  on: { backgroundColor: colors.text, borderColor: colors.text },
  focused: { borderColor: colors.focus },
  label: { color: colors.text, fontSize: isTV ? 22 : 15, fontWeight: '700' },
  onLabel: { color: colors.background },
}));
