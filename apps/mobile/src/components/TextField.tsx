import { forwardRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

/**
 * A text input styled for the dark theme, outlined when focused. On a TV it is
 * always one line: a multi-line box can't be typed into with the remote.
 */
export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextInputProps>(function TextField({ style, onFocus, onBlur, ...props }, ref) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={colors.textMuted}
      selectionColor={colors.accent}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[styles.input, focused && styles.focused, style]}
      {...props}
      multiline={realTV ? false : props.multiline}
    />
  );
});

const styles = themed(() => ({
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: isTV ? 14 : 16,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: isTV ? spacing.md : 12,
    fontSize: isTV ? 26 : 17,
  },
  focused: { borderColor: colors.accent },
}));
