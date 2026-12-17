import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LogoMark } from '@/components/Logo';
import { FocusButton } from '@/components/FocusButton';
import { QrCode } from '@/components/QrCode';
import { Notice, errorText } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import {
  appleSignInAvailable,
  cleanCode,
  googleSignInAvailable,
  looksLikeEmail,
  passwordProblem,
  sendEmailCode,
  setPassword,
  signInWithPassword,
  signInWithApple,
  signInWithGoogle,
  verifyEmailCode,
} from '@/lib/authActions';
import { colors, spacing, themed } from '@/lib/theme';
import { linkTvUrl, spacedCode, useTvSignIn } from '@/lib/tvApi';
import { bigScreen, realTV } from '@/lib/layout';
import { markOnce } from '@/lib/probe';
import { pendingSharedTitle } from '@/lib/returnTo';
import { APP_STORE_URL, appTitleLink } from '@/lib/shareOut';

// Sign in with Apple isn't part of the Apple TV app.
const AppleAuthentication = (Platform.isTV ? null : require('expo-apple-authentication')) as typeof import('expo-apple-authentication');

const isTV = bigScreen;
type Mode = 'password' | 'create' | 'reset' | 'code';

export default function SignIn() {
  markOnce('5 sign-in screen');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPasswordText] = useState('');
  const [name, setName] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  // Phones and the website use a password; a TV (typing with a remote) uses an emailed code.
  // Making an account and resetting a password both confirm the email with a code first.
  const [mode, setMode] = useState<Mode>(realTV ? 'code' : 'password');
  const [busy, setBusy] = useState<'email' | 'code' | 'password' | 'apple' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showApple, setShowApple] = useState(false);
  // On a TV, sign in with your phone first; email stays as a fallback.
  const [usePhone, setUsePhone] = useState(realTV);
  const tv = useTvSignIn(realTV && usePhone);
  // Someone opened a title a friend texted or emailed them.
  const [shared] = useState(pendingSharedTitle);
  const iPhone = Platform.OS === 'web' && typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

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

  const signIn = () =>
    run('password', async () => {
      if (!looksLikeEmail(email)) throw new Error('Enter your email address.');
      if (!password) throw new Error('Enter your password.');
      await signInWithPassword(email, password);
    });

  const sendCode = () =>
    run('email', async () => {
      if (!looksLikeEmail(email)) throw new Error('Enter your email address.');
      if (mode === 'create' && !name.trim()) throw new Error('Enter your name, so friends can find you.');
      if (mode === 'create' || mode === 'reset') {
        const problem = passwordProblem(password);
        if (problem) throw new Error(problem);
      }
      await sendEmailCode(email, mode === 'create' ? name : undefined);
      setStep('code');
      setCode('');
    });

  const verify = () =>
    run('code', async () => {
      if (cleanCode(code).length < 6) throw new Error('Enter the code from the email.');
      await verifyEmailCode(email, code);
      if (mode === 'create' || mode === 'reset') await setPassword(password);
    });

  const switchMode = (next: Mode) => {
    setMode(next);
    setStep('email');
    setError(null);
  };
  const passwordField = (label: string, isNew: boolean, onSubmit: () => void) => (
    <>
      <Text style={[styles.label, styles.gap]}>{label}</Text>
      <TextField
        value={password}
        onChangeText={setPasswordText}
        placeholder={isNew ? 'At least 8 characters' : 'Your password'}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        textContentType={isNew ? 'newPassword' : 'password'}
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        accessibilityLabel={label}
      />
    </>
  );

  if (realTV && usePhone) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.tvRow}>
          <View style={styles.tvText}>
            <View style={styles.brand}>
            <LogoMark size={isTV ? 64 : 36} />
            <Text style={styles.brandText}>Couch Club</Text>
          </View>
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
          <View style={styles.brand}>
            <LogoMark size={isTV ? 64 : 36} />
            <Text style={styles.brandText}>Couch Club</Text>
          </View>
          <Text style={styles.title}>Your shows, your shelves, your friends.</Text>
          <Text style={styles.lead}>
            Free for everyone. Sign in to keep your shelves on every phone and TV you use.
          </Text>

          {shared ? (
            <View style={styles.sharedCard}>
              <Text style={styles.sharedTitle}>{shared.name ? `A friend shared ${shared.name} with you` : 'A friend shared a show with you'}</Text>
              <Text style={styles.label}>
                {iPhone ? 'Open it in the Couch Club app, or sign in below to see it here.' : 'Sign in or make a free account below and it opens right away.'}
              </Text>
              {iPhone ? (
                <View style={styles.modes}>
                  <FocusButton label="Open in the app" size="small" variant="primary" onPress={() => Linking.openURL(appTitleLink(shared.path)).catch(() => undefined)} />
                  <FocusButton label="Get the iPhone app" size="small" onPress={() => Linking.openURL(APP_STORE_URL).catch(() => undefined)} />
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.card}>
            {step === 'email' && !realTV ? (
              <View style={styles.modes}>
                <FocusButton label="Sign in" size="small" variant={mode === 'password' || mode === 'code' ? 'primary' : 'ghost'} onPress={() => switchMode('password')} />
                <FocusButton label="Create account" size="small" variant={mode === 'create' ? 'primary' : 'ghost'} onPress={() => switchMode('create')} />
              </View>
            ) : null}
            {step === 'email' && mode === 'reset' ? <Text style={styles.label}>Choose a new password. We will email you a code to check it is you.</Text> : null}
            {step === 'email' ? (
              <>
                {mode === 'create' ? (
                  <>
                    <Text style={styles.label}>Your name</Text>
                    <TextField
                      value={name}
                      onChangeText={setName}
                      placeholder="e.g. Jenna Smith"
                      autoComplete="name"
                      textContentType="name"
                      maxLength={50}
                      returnKeyType="next"
                      accessibilityLabel="Your name"
                    />
                    <View style={styles.gap} />
                  </>
                ) : null}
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
                  returnKeyType={mode === 'code' ? 'send' : 'next'}
                  onSubmitEditing={mode === 'code' ? sendCode : undefined}
                  accessibilityLabel="Email"
                />
                {mode === 'password' ? passwordField('Password', false, signIn) : null}
                {mode === 'create' ? passwordField('Choose a password', true, sendCode) : null}
                {mode === 'reset' ? passwordField('New password', true, sendCode) : null}
                <FocusButton
                  label={mode === 'password' ? 'Sign in' : mode === 'create' ? 'Create account' : mode === 'reset' ? 'Email me a code' : 'Email me a sign-in code'}
                  variant="primary"
                  onPress={mode === 'password' ? signIn : sendCode}
                  busy={busy === 'password' || busy === 'email'}
                  disabled={!!busy}
                  style={styles.gap}
                />
                {realTV ? (
                  // A TV signs in with an emailed code by default; a password works too
                  // (App Review signs in with a demo account that has no inbox to read).
                  <View style={styles.row}>
                    {mode === 'code' ? <FocusButton label="Use a password instead" size="small" variant="ghost" onPress={() => switchMode('password')} /> : null}
                    {mode === 'password' ? <FocusButton label="Email me a code instead" size="small" variant="ghost" onPress={() => switchMode('code')} /> : null}
                  </View>
                ) : (
                  <View style={styles.row}>
                    {mode === 'password' ? <FocusButton label="Forgot password?" size="small" variant="ghost" onPress={() => switchMode('reset')} /> : null}
                    {mode !== 'password' ? <FocusButton label="Back to sign in" size="small" variant="ghost" onPress={() => switchMode('password')} /> : null}
                    {mode !== 'code' ? <FocusButton label="Email me a code instead" size="small" variant="ghost" onPress={() => switchMode('code')} /> : null}
                  </View>
                )}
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
                  label={mode === 'create' ? 'Confirm and create account' : mode === 'reset' ? 'Confirm and save password' : 'Sign in'}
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
  sharedCard: { backgroundColor: colors.surface, borderRadius: 20, padding: spacing.md, gap: spacing.sm, borderWidth: 1.5, borderColor: colors.accent },
  sharedTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    padding: isTV ? spacing.xl * 2 : spacing.lg,
    maxWidth: isTV ? 900 : 520,
    width: '100%',
    alignSelf: 'center',
  },
  // The logo's own wordmark is white; text in the theme color reads in light mode too.
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: isTV ? 8 : 4 },
  brandText: { color: colors.text, fontSize: isTV ? 40 : 24, fontWeight: '900', letterSpacing: -0.3 },
  title: { color: colors.text, fontWeight: '800', fontSize: isTV ? 52 : 30, marginTop: spacing.sm },
  lead: { color: colors.textMuted, fontSize: isTV ? 24 : 16, marginTop: spacing.sm, marginBottom: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: spacing.lg, marginBottom: spacing.md },
  label: { color: colors.textMuted, fontSize: isTV ? 22 : 14, marginBottom: spacing.sm },
  code: { letterSpacing: 8, fontSize: isTV ? 36 : 24, textAlign: 'center' },
  gap: { marginTop: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: spacing.sm },
  modes: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  or: { color: colors.textMuted, fontSize: 14, marginBottom: spacing.sm },
  apple: { height: 46, width: '100%' },
  hint: { color: colors.textMuted, fontSize: 22, textAlign: 'center' },
  tvRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', padding: spacing.xl * 2 },
  tvText: { maxWidth: 820 },
  step: { color: colors.text, fontSize: 26, marginTop: spacing.md },
  tvCode: { color: colors.accent, fontSize: 56, fontWeight: '900', letterSpacing: 8, marginTop: spacing.xl },
}));
