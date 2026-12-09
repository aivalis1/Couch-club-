import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen } from '@/lib/layout';

/** A one-line message: errors in red, everything else muted. */
export function Notice({ text, tone = 'info' }: { text: string; tone?: 'info' | 'error' | 'success' }) {
  return (
    <View
      style={[styles.box, tone === 'error' && styles.error, tone === 'success' && styles.success]}
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.text, tone === 'error' && styles.errorText]}>{text}</Text>
    </View>
  );
}

/** Supabase and fetch errors as a sentence a person can read. */
export function errorText(err: unknown, fallback = 'Something went wrong. Try again.'): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message) {
    return err.message;
  }
  return fallback;
}

const styles = themed(() => ({
  box: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginVertical: spacing.sm,
  },
  error: { backgroundColor: colors.dangerSurface },
  success: { backgroundColor: colors.successSurface },
  text: { color: colors.text, fontSize: bigScreen ? 22 : 15 },
  errorText: { color: colors.danger },
}));
