import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { SocialFields, type TypedSocials } from '@/components/SocialFields';
import { ScrollView } from '@/components/TvScroll';
import { bigScreen } from '@/lib/layout';
import { useProfileActions } from '@/lib/profileApi';
import { readSocials, wrongSocials } from '@/lib/socials';
import { colors, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;

/** Offered once after signing in: add your social accounts to your profile, or skip it. */
export default function LinkSocial() {
  const [typed, setTyped] = useState<TypedSocials>({});
  const [error, setError] = useState<string | null>(null);
  const { setSocials: save } = useProfileActions();
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const read = readSocials(typed);
  const any = Object.values(typed).some((v) => v?.trim());
  const submit = () => {
    if (read.wrong.length) return setError(wrongSocials(read.wrong));
    setError(null);
    save.mutate(read.socials, { onSuccess: done, onError: (err) => setError(errorText(err)) });
  };
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.title} accessibilityRole="header">
            Link your social media
          </Text>
          <Text style={styles.lead}>Add any you like, so friends can find you there. Anyone on Couch Club can see them on your profile. You can change them any time in Edit profile.</Text>
          <SocialFields value={typed} onChange={setTyped} />
          {error ? <Notice text={error} tone="error" /> : null}
          <FocusButton label="Save" variant="primary" busy={save.isPending} disabled={!any} onPress={submit} style={styles.gap} />
          <FocusButton label="Skip" variant="ghost" onPress={done} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl * 2 : spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl * 2, maxWidth: isTV ? 720 : 560, width: '100%', alignSelf: 'center' },
  title: { color: colors.text, fontSize: isTV ? 44 : 28, fontWeight: '900', marginTop: spacing.lg },
  lead: { color: colors.textMuted, fontSize: isTV ? 22 : 15, lineHeight: isTV ? 30 : 21, marginBottom: spacing.md },
  gap: { marginTop: spacing.sm },
}));
