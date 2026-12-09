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
            <Text style={styles.step}>1. Open the Couch Club app on your Apple TV or Google TV. It shows an 8-letter code.</Text>
            <Text style={styles.step}>2. Type that code here. Your TV signs in to your account.</Text>
            <Notice
              text="The Couch Club TV app isn't in the Apple TV or Google TV app store yet, so there's no code to enter for now. Until it is, tap Watch on any show to open it in the streaming app, then AirPlay or cast it to your TV."
              tone="info"
            />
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
  step: { color: colors.text, fontSize: 15, lineHeight: 21 },
  code: { fontSize: 28, letterSpacing: 6, textAlign: 'center' },
}));
