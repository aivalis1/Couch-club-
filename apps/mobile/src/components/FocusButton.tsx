import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors, depth, spacing, themed } from '@/lib/theme';

const isTV = Platform.isTV;

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'light' | 'glass';
  size?: 'normal' | 'small';
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
  /** Takes the remote's focus when the screen opens (TV). */
  preferFocus?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A button that works with touch and with a TV remote (white outline when focused). */
export function FocusButton({
  label,
  onPress,
  variant = 'secondary',
  size = 'normal',
  disabled,
  busy,
  accessibilityLabel,
  preferFocus,
  style,
}: Props) {
  const [focused, setFocused] = useState(false);
  const inactive = disabled || busy;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!inactive, busy: !!busy }}
      disabled={inactive}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      hasTVPreferredFocus={preferFocus}
      style={({ pressed }) => [
        styles.base,
        size === 'small' && styles.small,
        styles[variant],
        (pressed || focused) && styles.focused,
        inactive && styles.disabled,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'light' ? colors.onAccent : colors.text} />
      ) : (
        <Text
          style={[
            styles.label,
            size === 'small' && styles.smallLabel,
            (variant === 'primary' || variant === 'light') && styles.primaryLabel,
            variant === 'danger' && styles.dangerLabel,
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = themed(() => ({
  base: {
    borderRadius: isTV ? 14 : 10,
    borderWidth: 3,
    borderColor: 'transparent',
    paddingHorizontal: isTV ? spacing.lg : spacing.md,
    paddingVertical: isTV ? spacing.md : 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: isTV ? 64 : 44,
  },
  small: {
    paddingHorizontal: isTV ? spacing.md : 10,
    paddingVertical: isTV ? spacing.sm : 6,
    minHeight: isTV ? 52 : 34,
  },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.surfaceRaised },
  danger: { backgroundColor: colors.dangerSurface },
  ghost: { backgroundColor: 'transparent' },
  // For buttons over pictures: solid cream, and see-through.
  light: { backgroundColor: colors.text, ...depth.button },
  glass: { backgroundColor: colors.scheme === 'dark' ? 'rgba(244,241,236,0.16)' : 'rgba(255,255,255,0.7)' },
  focused: { borderColor: colors.focus, transform: [{ scale: isTV ? 1.05 : 0.98 }] },
  disabled: { opacity: 0.45 },
  label: { color: colors.text, fontSize: isTV ? 24 : 16, fontWeight: '700' },
  smallLabel: { fontSize: isTV ? 20 : 14 },
  primaryLabel: { color: colors.onAccent },
  dangerLabel: { color: colors.danger },
}));
