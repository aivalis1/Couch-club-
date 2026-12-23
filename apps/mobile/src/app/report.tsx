import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/lib/auth';
import { REPORT_REASONS, useSafetyActions, type ReportKind } from '@/lib/safetyApi';
import { colors, spacing, themed } from '@/lib/theme';
import { FocusRow } from '@/components/FocusRow';

const WHAT: Record<ReportKind, string> = { post: 'post', comment: 'comment', profile: 'profile', message: 'message' };

/**
 * Report a post, comment, message or person. The owner reviews every report.
 * Params: kind, id (what is reported), userId and name (who posted it, for Block).
 */
export default function ReportScreen() {
  const params = useLocalSearchParams<{ kind: ReportKind; id: string; userId?: string; name?: string }>();
  const kind: ReportKind = params.kind === 'comment' || params.kind === 'profile' || params.kind === 'message' ? params.kind : 'post';
  const { session } = useAuth();
  const actions = useSafetyActions();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [sent, setSent] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = params.name || 'this person';
  const canBlock = !!params.userId && params.userId !== session?.user.id;

  const send = () => {
    if (!reason || !params.id) return;
    setError(null);
    const text = [reason, details.trim()].filter(Boolean).join(': ');
    actions.report.mutate({ kind, id: params.id, reason: text }, { onSuccess: () => setSent(true), onError: (err) => setError(errorText(err)) });
  };

  const block = () => {
    if (!params.userId) return;
    setError(null);
    actions.block.mutate(params.userId, { onSuccess: () => setBlocked(true), onError: (err) => setError(errorText(err)) });
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={`Report ${WHAT[kind]}`} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {sent ? (
          <>
            <Text style={styles.title}>Thanks for telling us.</Text>
            <Text style={styles.muted}>We review every report within 24 hours and remove anything that breaks the rules.</Text>
          </>
        ) : (
          <>
            <Text style={styles.title}>What's wrong with this {WHAT[kind]}?</Text>
            <Text style={styles.muted}>Only the Couch Club team sees your report. {params.name ? `${params.name} isn't told who reported it.` : ''}</Text>
            <FocusRow style={styles.reasons}>
              {REPORT_REASONS.map((r) => (
                <FocusButton key={r} label={r} size="small" variant={reason === r ? 'primary' : 'secondary'} onPress={() => setReason(r)} />
              ))}
            </FocusRow>
            <TextField value={details} onChangeText={setDetails} placeholder="Anything else we should know (optional)" maxLength={400} multiline />
            <FocusButton label="Send report" variant="primary" disabled={!reason} busy={actions.report.isPending} onPress={send} style={styles.left} />
          </>
        )}

        {canBlock ? (
          <View style={styles.blockBox}>
            <Text style={styles.cardTitle}>{blocked ? `You blocked ${who}` : `Block ${who}`}</Text>
            <Text style={styles.muted}>
              {blocked
                ? "You won't see their posts, comments, messages or friend requests. You can unblock them from Profile, Blocked people."
                : "You won't see their posts, comments, messages or friend requests, and you'll stop being friends. They aren't told."}
            </Text>
            {!blocked ? <FocusButton label={`Block ${who}`} variant="danger" size="small" busy={actions.block.isPending} onPress={block} style={styles.left} /> : null}
          </View>
        ) : null}

        {error ? <Notice text={error} tone="error" /> : null}
        {sent || blocked ? <FocusButton label="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.left} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl, maxWidth: 640, width: '100%', alignSelf: 'center' },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  left: { alignSelf: 'flex-start' },
  blockBox: { backgroundColor: colors.surface, borderRadius: 22, padding: spacing.md, gap: spacing.sm, marginTop: spacing.md },
}));
