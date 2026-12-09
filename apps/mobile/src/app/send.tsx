import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PersonRow } from '@/components/PersonRow';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SharedItem } from '@/components/SharedItem';
import { TextField } from '@/components/TextField';
import { useFeed, useFriends } from '@/lib/friendsApi';
import { useMessageActions } from '@/lib/messagesApi';
import { shareOut } from '@/lib/shareOut';
import { colors, spacing, themed } from '@/lib/theme';
import type { PickTitle } from '@/lib/watch';

/**
 * Send a post or a show to friends: tick one or more, add a note, send.
 * It lands in each friend's Messages, and they get an email.
 * Params: post (a feed post's id) and/or kind, id, name, poster, year (the show).
 */
export default function SendScreen() {
  const p = useLocalSearchParams<{ post?: string; kind?: string; id?: string; name?: string; poster?: string; year?: string; to?: string }>();
  const title: PickTitle | undefined =
    p.id && p.kind ? { kind: p.kind === 'movie' ? 'movie' : 'show', externalId: p.id, name: p.name ?? '', posterPath: p.poster || undefined, year: p.year ? Number(p.year) : undefined } : undefined;
  const friends = useFriends();
  const everyone = useFeed('everyone');
  const mine = useFeed('friends');
  const post = p.post ? [...(mine.data ?? []), ...(everyone.data ?? [])].find((x) => x.id === p.post) : undefined;
  const { send } = useMessageActions();
  const [picked, setPicked] = useState<string[]>(p.to ? [p.to] : []);
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('');
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = (friends.data?.friends ?? []).filter((f) => !filter.trim() || f.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const toggle = (id: string) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const names = (friends.data?.friends ?? []).filter((f) => picked.includes(f.id)).map((f) => f.name.split(/\s+/)[0]);

  const go = () => {
    setError(null);
    send.mutate(
      { to: picked, body: note, title: post?.title ?? title, postId: post?.id ?? p.post },
      { onSuccess: () => setSent(true), onError: (err) => setError(errorText(err, "Couldn't send that.")) },
    );
  };

  const shown = post?.title ?? title;

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader title="Send to friends" subtitle={shown?.name} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <SharedItem
            title={shown}
            post={post && !post.mine ? { id: post.id, author: post.author, watching: post.watching, recommend: post.recommend, headline: post.headline, body: post.body } : undefined}
          />

          {sent ? (
            <View style={styles.done}>
              <Ionicons name="checkmark-circle" size={40} color={colors.accent} />
              <Text style={styles.doneTitle}>Sent to {names.join(', ')}</Text>
              <Text style={styles.muted}>It's in your Messages with them. They'll get an email too.</Text>
              <View style={styles.row}>
                <FocusButton label="Done" variant="primary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
                {picked.length === 1 ? <FocusButton label="Open the chat" onPress={() => router.replace({ pathname: '/chat/[id]', params: { id: picked[0] } })} /> : null}
              </View>
            </View>
          ) : (
            <>
              <TextField value={note} onChangeText={setNote} placeholder="Add a note (optional)" maxLength={2000} multiline />
              <Text style={styles.label}>PICK FRIENDS</Text>
              {(friends.data?.friends.length ?? 0) > 6 ? <TextField value={filter} onChangeText={setFilter} placeholder="Search your friends" autoCorrect={false} /> : null}
              {friends.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
              {friends.isSuccess && !friends.data.friends.length ? (
                <View style={styles.gap}>
                  <Text style={styles.muted}>You can send things to your friends on Couch Club. Add some first.</Text>
                  <FocusButton label="Find friends" variant="primary" onPress={() => router.push('/find')} style={styles.left} />
                </View>
              ) : null}
              {list.map((f) => {
                const on = picked.includes(f.id);
                return (
                  <Pressable key={f.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(f.id)}>
                    <PersonRow
                      person={f}
                      right={
                        <View style={[styles.box, on && styles.boxOn]}>{on ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}</View>
                      }
                    />
                  </Pressable>
                );
              })}
              {error ? <Notice text={error} tone="error" /> : null}
              <FocusButton
                label={picked.length ? `Send to ${names.length === 1 ? names[0] : `${names.length} friends`}` : 'Pick who to send it to'}
                variant="primary"
                disabled={!picked.length || !shown}
                busy={send.isPending}
                onPress={go}
              />
              {shown ? (
                <View style={styles.more}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      router.replace({
                        pathname: '/share',
                        params: { kind: shown.kind, id: shown.externalId, name: shown.name, poster: shown.posterPath ?? '', year: shown.year ? String(shown.year) : '' },
                      })
                    }
                    style={styles.outside}
                  >
                    <Ionicons name="megaphone-outline" size={18} color={colors.textMuted} />
                    <Text style={styles.muted}>Post it on your feed instead</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={async () =>
                      setCopied(
                        (await shareOut(
                          `${shown.name}${shown.year ? ` (${shown.year})` : ''} is worth a watch. https://www.themoviedb.org/${shown.kind === 'movie' ? 'movie' : 'tv'}/${shown.externalId}`,
                        )) === 'copied',
                      )
                    }
                    style={styles.outside}
                  >
                    <Ionicons name="share-outline" size={18} color={colors.textMuted} />
                    <Text style={styles.muted}>{copied ? 'Copied, paste it anywhere' : 'Send outside Couch Club'}</Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2, maxWidth: 640, width: '100%', alignSelf: 'center' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.md },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  gap: { gap: spacing.sm },
  left: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  box: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  done: { alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.md },
  doneTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  more: { alignItems: 'center', marginTop: spacing.sm },
  outside: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
}));
