import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useAuth } from '@/lib/auth';
import { useFriendActions, useFriends, type Person } from '@/lib/friendsApi';
import { useBlockedIds, useSafetyActions } from '@/lib/safetyApi';
import { requireSupabase, supabase } from '@/lib/supabase';
import { colors, spacing, themed } from '@/lib/theme';

/** Someone's profile: add them as a friend, report them, or block them. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const mine = id === session?.user.id;
  const person = useQuery({
    queryKey: ['person', id],
    enabled: !!supabase && !!id,
    queryFn: async (): Promise<Person | null> => {
      const { data, error } = await requireSupabase().from('profiles').select('id, display_name, username, avatar_url').eq('id', id!).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        name: data.display_name || (data.username ? `@${data.username}` : 'Couch Club member'),
        username: data.username,
        avatarUrl: data.avatar_url,
      };
    },
  });
  const friends = useFriends();
  const friendActions = useFriendActions();
  const safety = useSafetyActions();
  const blocked = useBlockedIds().has(id ?? '');
  const [error, setError] = useState<string | null>(null);
  const report = { onError: (err: unknown) => setError(errorText(err)) };

  const p = person.data;
  const f = friends.data;
  const status = !p || !f ? 'none' : f.friends.some((x) => x.id === p.id) ? 'friend' : f.incoming.some((x) => x.id === p.id) ? 'incoming' : f.sent.some((x) => x.id === p.id) ? 'sent' : 'none';

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={p?.name ?? 'Profile'} />
      <ScrollView contentContainerStyle={styles.body}>
        {person.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {person.isSuccess && !p ? <Notice text="This profile isn't available." /> : null}
        {p ? (
          <>
            <View style={styles.identity}>
              <Avatar name={p.name} url={p.avatarUrl} size={96} />
              <Text style={styles.name}>{p.name}</Text>
              {p.username ? <Text style={styles.muted}>@{p.username}</Text> : null}
            </View>

            {mine ? (
              <FocusButton label="Edit your profile" onPress={() => router.push('/profile')} style={styles.center} />
            ) : blocked ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>You blocked {p.name}</Text>
                <Text style={styles.muted}>You don't see their posts, comments, messages or friend requests.</Text>
                <FocusButton label="Unblock" size="small" busy={safety.unblock.isPending} onPress={() => safety.unblock.mutate(p.id, report)} style={styles.left} />
              </View>
            ) : (
              <>
                <View style={styles.actions}>
                  {status === 'friend' ? (
                    <>
                      <FocusButton label="Message" size="small" variant="primary" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: p.id } })} />
                      <FocusButton label="Unfriend" size="small" onPress={() => friendActions.remove.mutate(p.id, report)} />
                    </>
                  ) : status === 'sent' ? (
                    <FocusButton label="Requested" size="small" onPress={() => friendActions.remove.mutate(p.id, report)} />
                  ) : status === 'incoming' ? (
                    <FocusButton label="Accept friend request" size="small" variant="primary" onPress={() => friendActions.accept.mutate(p.id, report)} />
                  ) : (
                    <FocusButton label="Add friend" size="small" variant="primary" onPress={() => friendActions.request.mutate(p.id, report)} />
                  )}
                </View>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Safety</Text>
                  <Text style={styles.muted}>Blocking hides their posts, comments, messages and friend requests from you, and ends your friendship. They aren't told.</Text>
                  <View style={styles.actions}>
                    <FocusButton
                      label="Report"
                      size="small"
                      onPress={() => router.push({ pathname: '/report', params: { kind: 'profile', id: p.id, userId: p.id, name: p.name } })}
                    />
                    <FocusButton label="Block" size="small" variant="danger" busy={safety.block.isPending} onPress={() => safety.block.mutate(p.id, report)} />
                  </View>
                </View>
              </>
            )}
          </>
        ) : null}
        {error ? <Notice text={error} tone="error" /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl, maxWidth: 640, width: '100%', alignSelf: 'center' },
  identity: { alignItems: 'center', gap: 4, marginTop: spacing.md },
  name: { color: colors.text, fontSize: 24, fontWeight: '900', marginTop: spacing.sm },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: spacing.md, gap: spacing.sm, marginTop: spacing.md },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  center: { alignSelf: 'center' },
  left: { alignSelf: 'flex-start' },
}));
