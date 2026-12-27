import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { timeAgo } from '@/lib/friendsApi';
import { useIsOwner } from '@/lib/ownerApi';
import { useOwnerReports, useResolveReport, type OwnerReport } from '@/lib/safetyApi';
import { colors, spacing, themed } from '@/lib/theme';
import { FocusRow } from '@/components/FocusRow';

const KIND: Record<string, string> = { post: 'Post', comment: 'Comment', profile: 'Profile' };
const REMOVE: Record<string, string> = { post: 'Take post down', comment: 'Delete comment', profile: 'Clear name and photo' };

/** Owner only: reports people filed. Apple expects them handled within 24 hours. */
export default function ReportsScreen() {
  const isOwner = useIsOwner().data === true;
  const reports = useOwnerReports(isOwner);
  const resolve = useResolveReport();
  const [error, setError] = useState<string | null>(null);
  const act = (r: OwnerReport, action: 'remove' | 'dismiss') => {
    setError(null);
    resolve.mutate({ id: r.id, action }, { onError: (err) => setError(errorText(err)) });
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Reports" />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.muted}>Things people reported. Take it down if it breaks the rules, or dismiss it. Blocking the person who posted it is up to whoever reported it.</Text>
        {reports.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {reports.error ? <Notice text={errorText(reports.error)} tone="error" /> : null}
        {error ? <Notice text={error} tone="error" /> : null}
        {reports.isSuccess && !reports.data.length ? <Text style={styles.muted}>No open reports.</Text> : null}
        {(reports.data ?? []).map((r) => (
          <View key={r.id} style={styles.card}>
            <Text style={styles.cardTitle}>
              {KIND[r.kind] ?? r.kind}
              {r.authorName ? ` by ${r.authorName}` : ''}
            </Text>
            <Text style={styles.content}>{r.content ?? 'Already removed.'}</Text>
            <Text style={styles.muted}>
              {r.reason} · reported by {r.reporterName} · {timeAgo(r.createdAt)}
            </Text>
            <FocusRow style={styles.actions}>
              {r.content ? <FocusButton label={REMOVE[r.kind] ?? 'Remove'} size="small" variant="danger" onPress={() => act(r, 'remove')} /> : null}
              <FocusButton label="Dismiss" size="small" onPress={() => act(r, 'dismiss')} />
              {r.authorId ? <FocusButton label="See profile" size="small" variant="ghost" onPress={() => router.push({ pathname: '/person', params: { id: r.authorId! } })} /> : null}
            </FocusRow>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl, maxWidth: 720, width: '100%', alignSelf: 'center' },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: spacing.md, gap: spacing.sm },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  content: { color: colors.text, fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
