import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PersonRow } from '@/components/PersonRow';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBlocked, useSafetyActions } from '@/lib/safetyApi';
import { colors, spacing, themed } from '@/lib/theme';

/** The people you blocked, with a way to unblock each. */
export default function BlockedPeople() {
  const blocked = useBlocked();
  const actions = useSafetyActions();
  const [error, setError] = useState<string | null>(null);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Blocked people" />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.muted}>You don't see posts, comments, messages or friend requests from people you block. Unblocking doesn't make you friends again.</Text>
        {blocked.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {blocked.error ? <Notice text={errorText(blocked.error)} tone="error" /> : null}
        {blocked.isSuccess && !blocked.data.length ? <Text style={styles.muted}>You haven't blocked anyone.</Text> : null}
        {(blocked.data ?? []).map((p) => (
          <PersonRow
            key={p.id}
            person={p}
            onPress={() => router.push({ pathname: '/person', params: { id: p.id } })}
            right={<FocusButton label="Unblock" size="small" onPress={() => actions.unblock.mutate(p.id, { onError: (err) => setError(errorText(err)) })} />}
          />
        ))}
        {error ? <Notice text={error} tone="error" /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl, maxWidth: 640, width: '100%', alignSelf: 'center' },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
}));
