import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PickPoster } from '@/components/PickPoster';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SearchResultRow } from '@/components/SearchResultRow';
import { TextField } from '@/components/TextField';
import { searchResultKey } from '@/lib/catalog';
import { useFriends, useGroups, useShare } from '@/lib/friendsApi';
import { isSearchable, useTitleSearch } from '@/lib/search';
import { shareOut, titleShareText } from '@/lib/shareOut';
import { colors, spacing, themed } from '@/lib/theme';
import { fromSearchResult, type PickTitle } from '@/lib/watch';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

/**
 * Share a show: tick "Watching now", "I recommend this" or both to post it
 * on the feed, add an optional title and description, and send it to any of
 * your friends (in Messages) and groups (in their chat) too.
 */
export default function ShareScreen() {
  const p = useLocalSearchParams<{ kind?: string; id?: string; name?: string; poster?: string; year?: string; group?: string; to?: string }>();
  const [title, setTitle] = useState<PickTitle | undefined>(
    p.id && p.kind ? { kind: p.kind === 'movie' ? 'movie' : 'show', externalId: p.id, name: p.name ?? '', posterPath: p.poster || undefined, year: p.year ? Number(p.year) : undefined } : undefined,
  );
  // Posting is optional: opened from a group or a friend, it starts as just a send.
  const [postIt, setPostIt] = useState(!p.group && !p.to);
  const [watching, setWatching] = useState(true);
  const [copied, setCopied] = useState(false);
  const [recommend, setRecommend] = useState(false);
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [groupIds, setGroupIds] = useState<string[]>(p.group ? [p.group] : []);
  const [friendIds, setFriendIds] = useState<string[]>(p.to ? [p.to] : []);
  const [friendFilter, setFriendFilter] = useState('');
  const [showAllFriends, setShowAllFriends] = useState(false);
  const friends = useFriends();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const groups = useGroups();
  const share = useShare();
  const search = useTitleSearch(title ? '' : query);

  const toggleGroup = (id: string) => setGroupIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const toggleFriend = (id: string) => setFriendIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const posting = postIt && (watching || recommend);
  const sending = groupIds.length + friendIds.length;
  const canSend = !!title && (posting || sending > 0);
  const allFriends = friends.data?.friends ?? [];
  const matching = allFriends.filter((f) => !friendFilter.trim() || f.name.toLowerCase().includes(friendFilter.trim().toLowerCase()));
  // Keep the list short: picked friends always show, then the first few unless "Show all" or a search.
  const shownFriends = showAllFriends || friendFilter.trim() ? matching : matching.filter((f, i) => i < 5 || friendIds.includes(f.id));
  const pickedNames = [
    ...allFriends.filter((f) => friendIds.includes(f.id)).map((f) => f.name.split(/\s+/)[0]),
    ...(groups.data ?? []).filter((g) => groupIds.includes(g.id)).map((g) => g.name),
  ];
  const sendTo = sending === 1 && pickedNames[0] ? pickedNames[0] : `${sending} ${friendIds.length && groupIds.length ? 'chats' : friendIds.length ? 'friends' : 'groups'}`;
  const sendLabel = posting && sending ? `Post and send to ${sendTo}` : posting ? 'Post to feed' : sending ? `Send to ${sendTo}` : 'Pick where to share';

  if (!title) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenHeader title="Share a show" subtitle="What are you watching?" />
        <View style={styles.body}>
          <TextField value={query} onChangeText={setQuery} placeholder="Search shows and films" autoFocus={!isTV} autoCorrect={false} returnKeyType="search" />
          {search.isFetching ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} /> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: spacing.sm }}>
            {(isSearchable(query) ? (search.data ?? []) : []).map((r) => (
              <SearchResultRow key={searchResultKey(r)} result={r} action="Pick" onPress={() => setTitle(fromSearchResult(r))} />
            ))}
          </ScrollView>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader title="Share" subtitle={title.name} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.titleRow}>
            <PickPoster title={title} width={64} onPress={() => setTitle(undefined)} />
            <View style={styles.grow}>
              <Text style={styles.titleName}>{title.name}</Text>
              <Pressable onPress={() => setTitle(undefined)} hitSlop={8}>
                <Text style={styles.link}>Change</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.label}>On your feed</Text>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: postIt }} onPress={() => setPostIt(!postIt)} style={[styles.choice, postIt && styles.tickOn]}>
            <Ionicons name="megaphone-outline" size={22} color={postIt ? colors.accent : colors.textMuted} />
            <View style={styles.grow}>
              <Text style={styles.tickLabel}>Post it on my feed</Text>
              <Text style={styles.muted}>{postIt ? 'Your friends see it in their feed' : 'Off: just send it to the friends and groups you pick below'}</Text>
            </View>
            <View style={[styles.toggle, postIt && styles.toggleOn]}>
              <View style={[styles.knob, postIt && styles.knobOn]} />
            </View>
          </Pressable>
          {postIt ? (
            <>
              <Tick label="Watching now" on={watching} onPress={() => setWatching(!watching)} />
              <Tick label="I recommend this" on={recommend} onPress={() => setRecommend(!recommend)} />
            </>
          ) : null}

          {posting ? (
            <>
              <Text style={styles.label}>Who can see it</Text>
              <View style={styles.audience}>
                <Audience icon="people" label="Friends only" help="Only your friends" on={!isPublic} onPress={() => setIsPublic(false)} />
                <Audience icon="globe-outline" label="Public" help="Everyone on Couch Club" on={isPublic} onPress={() => setIsPublic(true)} />
              </View>
            </>
          ) : null}

          <TextField value={headline} onChangeText={setHeadline} placeholder="Title (optional)" maxLength={80} />
          <TextField value={body} onChangeText={setBody} placeholder="Say something about it (optional)" maxLength={1000} multiline style={styles.multiline} />

          <Text style={styles.label}>Send to friends</Text>
          {friends.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
          {allFriends.length > 6 ? <TextField value={friendFilter} onChangeText={setFriendFilter} placeholder="Search your friends" autoCorrect={false} /> : null}
          {shownFriends.map((f) => (
            <Tick key={f.id} label={f.name} on={friendIds.includes(f.id)} onPress={() => toggleFriend(f.id)} />
          ))}
          {!showAllFriends && !friendFilter.trim() && shownFriends.length < matching.length ? (
            <Pressable onPress={() => setShowAllFriends(true)} hitSlop={8}>
              <Text style={styles.link}>Show all {allFriends.length} friends</Text>
            </Pressable>
          ) : null}
          {friends.isSuccess && !allFriends.length ? <Text style={styles.muted}>No friends yet. Find people on the Friends tab.</Text> : null}

          <Text style={styles.label}>Send to a group</Text>
          {groups.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
          {(groups.data ?? []).map((g) => (
            <Tick key={g.id} label={g.name} on={groupIds.includes(g.id)} onPress={() => toggleGroup(g.id)} />
          ))}
          {groups.isSuccess && !groups.data.length ? <Text style={styles.muted}>No groups yet. Make one on the Friends tab.</Text> : null}

          {error ? <Notice text={error} tone="error" /> : null}
          <FocusButton
            label={sendLabel}
            variant="primary"
            disabled={!canSend}
            busy={share.isPending}
            onPress={() => {
              setError(null);
              share.mutate(
                { title, watching, recommend, headline, body, groupIds, friendIds, isPublic },
                { onSuccess: () => router.back(), onError: (err) => setError(errorText(err, 'Could not share that.')) },
              );
            }}
          />
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              const result = await shareOut(
                titleShareText(title),
              );
              setCopied(result === 'copied');
            }}
            style={styles.outside}
          >
            <Ionicons name="share-outline" size={18} color={colors.textMuted} />
            <Text style={styles.muted}>{copied ? 'Copied, paste it anywhere' : 'Send outside Couch Club'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Audience({ icon, label, help, on, onPress }: { icon: 'people' | 'globe-outline'; label: string; help: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.choice, on && styles.tickOn]}>
      <Ionicons name={icon} size={22} color={on ? colors.accent : colors.textMuted} />
      <View style={styles.grow}>
        <Text style={styles.tickLabel}>{label}</Text>
        <Text style={styles.muted}>{help}</Text>
      </View>
      <View style={[styles.radio, on && styles.boxOn]}>{on ? <Ionicons name="checkmark" size={14} color={colors.onAccent} /> : null}</View>
    </Pressable>
  );
}

function Tick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={[styles.tick, on && styles.tickOn]}>
      <View style={[styles.box, on && styles.boxOn]}>{on ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}</View>
      <Text style={styles.tickLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  toggle: { width: 46, height: 28, borderRadius: 14, backgroundColor: colors.border, padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.accent },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
  audience: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: { flex: 1, minWidth: 220, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: 20, padding: spacing.md, borderWidth: 1.5, borderColor: 'transparent' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2 },
  grow: { flex: 1 },
  titleRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  titleName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  link: { color: colors.accent, fontWeight: '700', marginTop: 4 },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '800', marginTop: spacing.md, letterSpacing: 0.5 },
  muted: { color: colors.textMuted, fontSize: 14 },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  tick: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 20, padding: spacing.md, borderWidth: 1.5, borderColor: 'transparent' },
  tickOn: { borderColor: colors.accent },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  tickLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  outside: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'center', padding: spacing.md },
}));
