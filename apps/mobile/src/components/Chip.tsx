import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { colors, spacing, themed } from '@/lib/theme';

const isTV = Platform.isTV;

/** A pill that can be on or off: category filters, services, row categories. */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      onFocus={() => setFocused(true)}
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
  chip: {
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: isTV ? spacing.lg : 14,
    paddingVertical: isTV ? spacing.sm : 7,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  on: { backgroundColor: colors.accent, borderColor: colors.accent },
  focused: { borderColor: colors.focus },
  label: { color: colors.textMuted, fontSize: isTV ? 22 : 14, fontWeight: '700' },
  onLabel: { color: colors.onAccent },
}));
