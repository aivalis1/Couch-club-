import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { bigScreen } from '@/lib/layout';
import { useProfileActions } from '@/lib/profileApi';
import { colors, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;

/** Asked once of anyone without a name yet, so friends see who they are, not "Couch Club member". */
export default function Welcome() {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { setName: save } = useProfileActions();
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const submit = () => {
    if (!name.trim()) return setError('Enter your name.');
    setError(null);
    save.mutate(name, { onSuccess: done, onError: (err) => setError(errorText(err)) });
  };
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.body}>
        <Text style={styles.title}>What should friends call you?</Text>
        <Text style={styles.lead}>This is the name people see on your posts and when they search for you. You can change it on your profile.</Text>
        <TextField value={name} onChangeText={setName} placeholder="Your name" autoFocus={!isTV} autoComplete="name" textContentType="name" maxLength={50} returnKeyType="done" onSubmitEditing={submit} accessibilityLabel="Your name" />
        {error ? <Notice text={error} tone="error" /> : null}
        <FocusButton label="Save" variant="primary" busy={save.isPending} onPress={submit} style={styles.gap} />
        <FocusButton label="Later" variant="ghost" onPress={done} />
      </View>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl * 2 : spacing.lg, gap: spacing.sm, maxWidth: 560, width: '100%', alignSelf: 'center' },
  title: { color: colors.text, fontSize: isTV ? 44 : 28, fontWeight: '900', marginTop: spacing.lg },
  lead: { color: colors.textMuted, fontSize: isTV ? 22 : 15, lineHeight: isTV ? 30 : 21, marginBottom: spacing.md },
  gap: { marginTop: spacing.sm },
}));
