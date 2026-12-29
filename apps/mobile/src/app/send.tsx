import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PersonRow } from '@/components/PersonRow';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SharedItem } from '@/components/SharedItem';
import { ShareOutside } from '@/components/ShareOutside';
import { TextField } from '@/components/TextField';
import { sportsSubject, useFeed, useFriends, useGroups } from '@/lib/friendsApi';
import { useLatestGame } from '@/lib/gameScores';
import { useMessageActions } from '@/lib/messagesApi';
import { realTV } from '@/lib/layout';
import { outsideGame, outsideTeam, outsideTitle } from '@/lib/shareOut';
import { colors, spacing, themed } from '@/lib/theme';
import type { PickTitle } from '@/lib/watch';
import { FocusRow } from '@/components/FocusRow';

/**
 * Send a post or a show to friends and groups: tick one or more, add a note,
 * send. It lands in each friend's Messages (they get an email if it sits
 * unread) and in each group's chat.
 * Params: post (a feed post's id) and/or kind, id, name, poster, year (the show);
 * to (a friend to pre-pick) or group (a group to pre-pick).
 */
export default function SendScreen() {
  const p = useLocalSearchParams<{ post?: string; kind?: string; id?: string; name?: string; poster?: string; year?: string; to?: string; group?: string }>();
  const title: PickTitle | undefined =
    p.id && p.kind ? { kind: p.kind === 'movie' ? 'movie' : 'show', externalId: p.id, name: p.name ?? '', posterPath: p.poster || undefined, year: p.year ? Number(p.year) : undefined } : undefined;
  const friends = useFriends();
  const groups = useGroups();
  const everyone = useFeed('everyone');
  const mine = useFeed('friends');
  const post = p.post ? [...(mine.data ?? []), ...(everyone.data ?? [])].find((x) => x.id === p.post) : undefined;
  const { send } = useMessageActions();
  const [picked, setPicked] = useState<string[]>(p.to ? [p.to] : []);
  const [pickedGroups, setPickedGroups] = useState<string[]>(p.group ? [p.group] : []);
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = (friends.data?.friends ?? []).filter((f) => !filter.trim() || f.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const toggle = (id: string) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const toggleGroup = (id: string) => setPickedGroups((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const names = (friends.data?.friends ?? []).filter((f) => picked.includes(f.id)).map((f) => f.name.split(/\s+/)[0]);
  const groupNames = (groups.data ?? []).filter((g) => pickedGroups.includes(g.id)).map((g) => g.name);
  const destinations = [...names, ...groupNames];
  const count = picked.length + pickedGroups.length;
  const sendLabel = !count
    ? 'Pick who to send it to'
    : count === 1
      ? `Send to ${destinations[0] ?? (picked.length ? 'friend' : 'group')}`
      : !pickedGroups.length
        ? `Send to ${picked.length} friends`
        : !picked.length
          ? `Send to ${pickedGroups.length} groups`
          : `Send to ${picked.length} ${picked.length === 1 ? 'friend' : 'friends'} and ${pickedGroups.length} ${pickedGroups.length === 1 ? 'group' : 'groups'}`;
  const sentTo = destinations.length > 1 ? `${destinations.slice(0, -1).join(', ')} and ${destinations[destinations.length - 1]}` : destinations[0];

  const go = () => {
    setError(null);
    send.mutate(
      { to: picked, groupIds: pickedGroups, body: note, title: post?.title ?? title, postId: post?.id ?? p.post },
      { onSuccess: () => setSent(true), onError: (err) => setError(errorText(err, "Couldn't send that.")) },
    );
  };

  const shown = post?.title ?? title;
  // With its score as it is now, not as it was when it was posted.
  const game = useLatestGame(post?.game);
  // Only what the post is about goes outside, never the words of a friend's post.
  const outside = shown ? outsideTitle(shown) : game ? outsideGame(game) : post?.team ? outsideTeam(post.team) : undefined;

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader title="Send" subtitle={shown?.name ?? (post?.topic === 'sports' ? sportsSubject(post) : undefined)} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <SharedItem
            title={shown}
            post={
              post && (!post.mine || post.topic === 'sports')
                ? { id: post.id, author: post.author, topic: post.topic, game: post.game, team: post.team, watching: post.watching, recommend: post.recommend, headline: post.headline, body: post.body }
                : undefined
            }
          />

          {sent ? (
            <View style={styles.done}>
              <Ionicons name="checkmark-circle" size={40} color={colors.accent} />
              <Text style={styles.doneTitle}>Sent to {sentTo}</Text>
              <Text style={styles.muted}>
                {picked.length && pickedGroups.length
                  ? "It's in your Messages with your friends, and in each group's chat."
                  : picked.length
                    ? "It's in your Messages with them. They'll get an email too."
                    : pickedGroups.length === 1
                      ? "It's in the group chat."
                      : "It's in each group's chat."}
              </Text>
              <FocusRow style={styles.row}>
                <FocusButton label="Done" variant="primary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
                {picked.length === 1 && !pickedGroups.length ? (
                  <FocusButton label="Open the chat" onPress={() => router.replace({ pathname: '/chat/[id]', params: { id: picked[0] } })} />
                ) : null}
                {pickedGroups.length === 1 && !picked.length ? (
                  <FocusButton label="Open the group" onPress={() => router.replace({ pathname: '/group/[id]', params: { id: pickedGroups[0] } })} />
                ) : null}
              </FocusRow>
            </View>
          ) : (
            <>
              <TextField value={note} onChangeText={setNote} placeholder="Add a note (optional)" maxLength={2000} multiline />
              {/* Before the friends, or a long list of them hides it. */}
              {outside && !(realTV && !shown) ? (
                <>
                  <Text style={styles.label}>SHARE IT ON SOCIAL MEDIA, OR TEXT IT</Text>
                  <ShareOutside item={outside} note={note} />
                </>
              ) : null}
              <Text style={styles.label}>SEND TO FRIENDS ON COUCH CLUB</Text>
              {(friends.data?.friends.length ?? 0) > 6 ? <TextField value={filter} onChangeText={setFilter} placeholder="Search your friends" autoCorrect={false} /> : null}
              {friends.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
              {friends.isSuccess && !friends.data.friends.length ? (
                <View style={styles.gap}>
                  <Text style={styles.muted}>
                    {groups.data?.length ? 'No friends yet. You can still send it to one of your groups below.' : 'You can send things to your friends on Couch Club. Add some first.'}
                  </Text>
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
              {groups.data?.length ? (
                <>
                  <Text style={styles.label}>PICK GROUPS</Text>
                  {groups.data.map((g) => {
                    const on = pickedGroups.includes(g.id);
                    return (
                      <Pressable
                        key={g.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={g.name}
                        onPress={() => toggleGroup(g.id)}
                        style={styles.groupRow}
                      >
                        <View style={styles.groupIcon}>
                          <Text style={styles.groupInitial}>{g.name.slice(0, 1).toUpperCase()}</Text>
                        </View>
                        <View style={styles.grow}>
                          <Text style={styles.groupName}>{g.name}</Text>
                          <Text style={styles.muted}>
                            {g.members.length} {g.members.length === 1 ? 'member' : 'members'}
                          </Text>
                        </View>
                        <View style={[styles.box, on && styles.boxOn]}>{on ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}</View>
                      </Pressable>
                    );
                  })}
                </>
              ) : null}
              {error ? <Notice text={error} tone="error" /> : null}
              <FocusButton
                label={sendLabel}
                variant="primary"
                disabled={!count || !shown}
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
  grow: { flex: 1 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 22, padding: spacing.sm, paddingLeft: spacing.md },
  groupIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#1F6B5E', alignItems: 'center', justifyContent: 'center' },
  groupInitial: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  groupName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  left: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  box: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  done: { alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.md },
  doneTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  more: { alignItems: 'center', marginTop: spacing.sm },
  outside: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
}));
