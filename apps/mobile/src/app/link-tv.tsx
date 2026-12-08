import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useApproveTv } from '@/lib/tvApi';
import { colors, spacing, themed } from '@/lib/theme';

/** Phone: approve the code on the TV, so the TV signs in to this account. Opened by the TV's QR code too. */
export default function LinkTv() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState((params.code ?? '').toUpperCase());
  const approve = useApproveTv();
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Link a TV" />
      <View style={styles.body}>
        {approve.isSuccess ? (
          <>
            <Notice text="Done. Your TV is signing in now." tone="success" />
            <FocusButton label="Close" variant="primary" onPress={() => router.back()} />
          </>
        ) : (
          <>
            <Text style={styles.help}>Enter the 8-letter code on your TV. The TV will sign in to your account.</Text>
            <TextField
              value={code}
              onChangeText={setCode}
              placeholder="K7Q4 MDX2"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
              style={styles.code}
            />
            {approve.error ? <Notice text={errorText(approve.error, 'That code did not work.')} tone="error" /> : null}
            <FocusButton label="Sign in my TV" variant="primary" disabled={clean.length !== 8} busy={approve.isPending} onPress={() => approve.mutate(clean)} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.lg, gap: spacing.md },
  help: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  code: { fontSize: 28, letterSpacing: 6, textAlign: 'center' },
}));
