import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/lib/auth';
import { signOut } from '@/lib/authActions';
import { colors, spacing } from '@/lib/theme';

const isTV = Platform.isTV;

export default function Account() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = session?.user;
  const provider = user?.app_metadata?.provider;

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Account" />
      <View style={styles.body}>
        <Text style={styles.label}>Signed in as</Text>
        <Text style={styles.value}>{user?.email ?? 'Unknown'}</Text>
        {provider && provider !== 'email' ? (
          <Text style={styles.label}>with {provider === 'apple' ? 'Apple' : provider === 'google' ? 'Google' : provider}</Text>
        ) : null}
        <Text style={styles.free}>Couch Club is free. Every feature is unlocked.</Text>
        <FocusButton
          label="Sign out"
          variant="danger"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            setError(null);
            try {
              await signOut();
            } catch (err) {
              setError(errorText(err));
              setBusy(false);
            }
          }}
          style={styles.button}
        />
        {error ? <Notice text={error} tone="error" /> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.lg, maxWidth: 640 },
  label: { color: colors.textMuted, fontSize: isTV ? 22 : 14 },
  value: { color: colors.text, fontSize: isTV ? 32 : 20, fontWeight: '700', marginBottom: spacing.sm },
  free: { color: colors.textMuted, fontSize: isTV ? 22 : 15, marginTop: spacing.lg },
  button: { marginTop: spacing.lg, alignSelf: 'flex-start' },
});
