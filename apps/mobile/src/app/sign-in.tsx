import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Wordmark } from '@/components/Logo';
import { FocusButton } from '@/components/FocusButton';
import { QrCode } from '@/components/QrCode';
import { Notice, errorText } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import {
  appleSignInAvailable,
  cleanCode,
  googleSignInAvailable,
  looksLikeEmail,
  sendEmailCode,
  signInWithApple,
  signInWithGoogle,
  verifyEmailCode,
} from '@/lib/authActions';
import { colors, spacing, themed } from '@/lib/theme';
import { linkTvUrl, spacedCode, useTvSignIn } from '@/lib/tvApi';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState<'email' | 'code' | 'apple' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showApple, setShowApple] = useState(false);
  // On a TV, sign in with your phone first; email stays as a fallback.
  const [usePhone, setUsePhone] = useState(realTV);
  const tv = useTvSignIn(realTV && usePhone);

  useEffect(() => {
    appleSignInAvailable().then(setShowApple).catch(() => setShowApple(false));
  }, []);

  // Each action shows its own spinner and reports failures in one place.
  // On success the auth gate moves to the home board by itself.
  const run = async (which: NonNullable<typeof busy>, action: () => Promise<unknown>) => {
    setBusy(which);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const sendCode = () =>
    run('email', async () => {
      if (!looksLikeEmail(email)) throw new Error('Enter your email address.');
      await sendEmailCode(email);
      setStep('code');
      setCode('');
    });

  const verify = () =>
    run('code', async () => {
      if (cleanCode(code).length < 6) throw new Error('Enter the code from the email.');
      await verifyEmailCode(email, code);
    });

  if (realTV && usePhone) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.tvRow}>
          <View style={styles.tvText}>
            <Wordmark height={isTV ? 64 : 36} style={styles.brand} />
            <Text style={styles.title}>Sign in with your phone</Text>
            <Text style={styles.step}>1  Open Couch Club on your phone</Text>
            <Text style={styles.step}>2  Point your phone's camera at the code, or go to Profile, then Link a TV</Text>
            <Text style={styles.step}>3  Your rows, teams and friends appear here</Text>
            {tv.code ? <Text style={styles.tvCode}>{spacedCode(tv.code)}</Text> : null}
            {tv.error ? <Notice text={errorText(tv.error, 'Could not get a sign-in code.')} tone="error" /> : null}
            <FocusButton label="Use email instead" variant="ghost" onPress={() => setUsePhone(false)} style={styles.gap} />
          </View>
          <View>{tv.code ? <QrCode value={linkTvUrl(tv.code)} size={380} /> : null}</View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Wordmark height={isTV ? 64 : 36} style={styles.brand} />
          <Text style={styles.title}>Your shows, your shelves, your friends.</Text>
          <Text style={styles.lead}>
            Free for everyone. Sign in to keep your shelves on every phone and TV you use.
          </Text>

          <View style={styles.card}>
            {step === 'email' ? (
              <>
                <Text style={styles.label}>Email</Text>
                <TextField
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  returnKeyType="send"
                  onSubmitEditing={sendCode}
                  accessibilityLabel="Email"
                />
                <FocusButton
                  label="Email me a sign-in code"
                  variant="primary"
                  onPress={sendCode}
                  busy={busy === 'email'}
                  disabled={!!busy}
                  style={styles.gap}
                />
              </>
            ) : (
              <>
                <Text style={styles.label}>We sent a code to {email.trim()}</Text>
                <TextField
                  value={code}
                  onChangeText={(t) => setCode(cleanCode(t))}
                  placeholder="123456"
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  returnKeyType="done"
                  onSubmitEditing={verify}
                  accessibilityLabel="Sign-in code"
                  style={styles.code}
                />
                <FocusButton
                  label="Sign in"
                  variant="primary"
                  onPress={verify}
                  busy={busy === 'code'}
                  disabled={!!busy}
                  style={styles.gap}
                />
                <View style={styles.row}>
                  <FocusButton label="Send a new code" size="small" variant="ghost" onPress={sendCode} disabled={!!busy} />
                  <FocusButton
                    label="Use another email"
                    size="small"
                    variant="ghost"
                    onPress={() => {
                      setStep('email');
                      setError(null);
                    }}
                    disabled={!!busy}
                  />
                </View>
              </>
            )}

            {error ? <Notice text={error} tone="error" /> : null}
          </View>

          {!realTV && (showApple || googleSignInAvailable()) ? (
            <View style={styles.card}>
              <Text style={styles.or}>Or continue with</Text>
              {showApple ? (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                  cornerRadius={10}
                  style={styles.apple}
                  onPress={() => run('apple', signInWithApple)}
                />
              ) : null}
              {googleSignInAvailable() ? (
                <FocusButton
                  label="Continue with Google"
                  onPress={() => run('google', signInWithGoogle)}
                  busy={busy === 'google'}
                  disabled={!!busy}
                  style={styles.gap}
                />
              ) : null}
            </View>
          ) : null}

          {realTV ? (
            <Text style={styles.hint}>Use the same email as on your phone to see the same shelves.</Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    padding: isTV ? spacing.xl * 2 : spacing.lg,
    maxWidth: isTV ? 900 : 520,
    width: '100%',
    alignSelf: 'center',
  },
  brand: { alignSelf: 'flex-start', marginBottom: isTV ? 8 : 4 },
  title: { color: colors.text, fontWeight: '800', fontSize: isTV ? 52 : 30, marginTop: spacing.sm },
  lead: { color: colors.textMuted, fontSize: isTV ? 24 : 16, marginTop: spacing.sm, marginBottom: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: spacing.lg, marginBottom: spacing.md },
  label: { color: colors.textMuted, fontSize: isTV ? 22 : 14, marginBottom: spacing.sm },
  code: { letterSpacing: 8, fontSize: isTV ? 36 : 24, textAlign: 'center' },
  gap: { marginTop: spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  or: { color: colors.textMuted, fontSize: 14, marginBottom: spacing.sm },
  apple: { height: 46, width: '100%' },
  hint: { color: colors.textMuted, fontSize: 22, textAlign: 'center' },
  tvRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', padding: spacing.xl * 2 },
  tvText: { maxWidth: 820 },
  step: { color: colors.text, fontSize: 26, marginTop: spacing.md },
  tvCode: { color: colors.accent, fontSize: 56, fontWeight: '900', letterSpacing: 8, marginTop: spacing.xl },
}));
