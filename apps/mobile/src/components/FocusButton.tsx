import { cloneElement, isValidElement, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors, depth, spacing, themed, tvFocusInk, tvFocusLook } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';
import { useTVFocusMemory } from '@/lib/tvFocus';

const isTV = bigScreen;

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'light' | 'glass' | 'photoGlass';
  size?: 'normal' | 'small';
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
  /** Takes the remote's focus when the screen opens (TV). */
  preferFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  /** An icon before the label. */
  icon?: ReactNode;
  /** Called when the remote moves onto the button (TV). */
  onFocus?: () => void;
}

/** A button that works with touch and with a TV remote (white outline when focused). */
export function FocusButton({ label, onPress, variant = 'secondary', size = 'normal', disabled, busy, accessibilityLabel, preferFocus, style, icon, onFocus }: Props) {
  const ink =
    variant === 'primary'
      ? colors.onAccent
      : variant === 'light'
        ? PHOTO_DARK
        : variant === 'photoGlass'
          ? '#FFFFFF'
          : variant === 'danger'
            ? colors.danger
            : colors.text;
  const [focused, setFocused] = useState(false);
  const memory = useTVFocusMemory();
  const inactive = disabled || busy;
  // On a TV the button the remote is on turns solid white with dark writing.
  const lit = realTV && focused;
  const shownIcon = lit && isValidElement<{ color?: string }>(icon) ? cloneElement(icon, { color: tvFocusInk() }) : icon;

  return (
    <Pressable
      ref={memory.setRef}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!inactive, busy: !!busy }}
      // On a TV a button that turns disabled while the remote is on it drops
      // the remote, which then jumps to the top of the page (as Refresh did
      // while it loaded). There it stays selectable and a press does nothing.
      disabled={realTV ? false : inactive}
      onPress={() => {
        if (!inactive) onPress();
      }}
      onFocus={() => {
        setFocused(true);
        memory.noteFocus();
        onFocus?.();
      }}
      onBlur={() => setFocused(false)}
      hasTVPreferredFocus={preferFocus}
      {...({ dataSet: preferFocus ? { tvPreferred: 'true' } : undefined } as object)}
      // TV: when the remote lands here, the page scrolls to bring it to the middle of the screen.
      {...(realTV ? ({ scrollSnapAlign: 'center' } as object) : {})}
      style={({ pressed }) => [
        styles.base,
        size === 'small' && styles.small,
        styles[variant],
        (pressed || focused) && styles.focused,
        inactive && styles.disabled,
        style,
        lit && tvFocusLook.fill,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={lit ? tvFocusInk() : ink} />
      ) : (
        <>
          {shownIcon}
          <Text
            style={[
              styles.label,
              size === 'small' && styles.smallLabel,
              variant === 'primary' && styles.primaryLabel,
              variant === 'light' && styles.lightLabel,
              variant === 'photoGlass' && styles.photoLabel,
              variant === 'danger' && styles.dangerLabel,
              lit && tvFocusLook.ink,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

// Buttons over pictures look the same in light and dark.
const PHOTO_DARK = '#14161C';

const styles = themed(() => ({
  base: {
    borderRadius: isTV ? 14 : 999,
    borderWidth: 3,
    borderColor: 'transparent',
    paddingHorizontal: isTV ? spacing.lg : spacing.md,
    paddingVertical: isTV ? spacing.md : 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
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
  glass: {
    backgroundColor: colors.scheme === 'dark' ? 'rgba(244,241,236,0.16)' : 'rgba(255,255,255,0.7)',
  },
  // For buttons over pictures: solid cream, and see-through.
  light: { backgroundColor: '#F4F1EC', ...depth.button },
  photoGlass: { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.25)', borderWidth: 1 },
  focused: {
    borderColor: colors.focus,
    transform: [{ scale: isTV ? 1.05 : 0.98 }],
  },
  disabled: { opacity: 0.45 },
  label: { color: colors.text, fontSize: isTV ? 24 : 16, fontWeight: '700' },
  smallLabel: { fontSize: isTV ? 20 : 14 },
  primaryLabel: { color: colors.onAccent },
  lightLabel: { color: PHOTO_DARK },
  photoLabel: { color: '#FFFFFF' },
  dangerLabel: { color: colors.danger },
}));
