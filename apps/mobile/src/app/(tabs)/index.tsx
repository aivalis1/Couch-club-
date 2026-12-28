import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { FlatList, ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { LovesCard } from '@/components/LovesCard';
import { PostCard } from '@/components/PostCard';
import { SuggestionStrip } from '@/components/SuggestionStrip';
import { TabHeader } from '@/components/TabHeader';
import { useAuth } from '@/lib/auth';
import { useFeed, useFriendLoves, useFriends, useGroups, useUnreadGroups, type FeedScope, type FeedTopic, type Person } from '@/lib/friendsApi';
import { Chip } from '@/components/Chip';
import { UnreadBadge } from '@/components/UnreadBadge';
import { useUnreadMessages } from '@/lib/messagesApi';
import { mixFeed } from '@/lib/loves';
import { useReels } from '@/lib/reels';
import { useProfile } from '@/lib/profileApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { pickPoster } from '@/lib/watch';
import { bigScreen, feedColumn, landing, realTV } from '@/lib/layout';
import { markOnce } from '@/lib/probe';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;
type Segment = 'feed' | 'groups';

// TVs and computers open on Home (Watch); Friends is one press away.

/** Friends: the feed of what friends are watching and recommend, Reels, and private groups. */
export default function Friends() {
  markOnce('6 Friends screen');
  const { configured } = useAuth();
  const [segment, setSegment] = useState<Segment>('feed');
  const unread = useUnreadGroups();
  const friends = useFriends();
  const incoming = friends.data?.incoming.length ?? 0;
  const unreadMessages = useUnreadMessages();
  // An effect, not <Redirect>: a Redirect would fire again every time Friends is opened.
  useEffect(() => {
    if (bigScreen && !landing.onHome) router.replace('/watch');
  }, []);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader
        title="Friends"
        narrow
        right={
          <>
          <Pressable accessibilityRole="button" accessibilityLabel={unreadMessages ? `Messages, ${unreadMessages} unread` : 'Messages'} onPress={() => router.push('/messages')} hitSlop={8} style={[styles.findButton, styles.iconOnly]}>
            <Ionicons name="paper-plane-outline" size={isTV ? 20 : 17} color={colors.text} />
            {unreadMessages ? <Text style={styles.badge}>{unreadMessages > 99 ? '99+' : unreadMessages}</Text> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Find friends" onPress={() => router.push('/find')} hitSlop={8} style={styles.findButton}>
            <Ionicons name="person-add-outline" size={16} color={colors.text} />
            <Text style={styles.findText}>Add friends</Text>
            {incoming ? <Text style={styles.badge}>{incoming}</Text> : null}
          </Pressable>
          </>
        }
      />
      <View style={feedColumn}>
        <View style={styles.segments}>
          <SegmentButton label="Feed" on={segment === 'feed'} onPress={() => setSegment('feed')} />
          <SegmentButton label="Reels" icon="play" on={false} onPress={() => router.push('/reels')} />
          <SegmentButton label="Groups" on={segment === 'groups'} onPress={() => setSegment('groups')} badge={unread.total} />
        </View>
      </View>
      {!configured ? (
        <View style={[styles.pad, feedColumn]}>
          <Notice text="Sign in to see your friends' feed and groups." />
        </View>
      ) : segment === 'feed' ? (
        <Feed />
      ) : (
        <Groups />
      )}
    </SafeAreaView>
  );
}

function SegmentButton({ label, on, onPress, icon, badge = 0 }: { label: string; on: boolean; onPress: () => void; icon?: 'play'; badge?: number }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.segment, on && styles.segmentOn]}>
      {icon ? <Ionicons name={icon} size={14} color={on ? colors.background : colors.textMuted} /> : null}
      <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{label}</Text>
      <UnreadBadge count={badge} />
    </Pressable>
  );
}

/** The row of friends along the top, each in a gradient ring, with you first to post. */
function FriendsRow({ topic }: { topic: FeedTopic }) {
  const friends = useFriends();
  const profile = useProfile();
  // Friends who posted show first, in a reel ring that opens their reel. The rest
  // are plain circles that open their profile, so a ring always means a reel.
  const reels = useReels('friends').reels;
  const reelBy = new Map<string, string>();
  for (const r of reels) if (r.friend && !reelBy.has(r.friend.id)) reelBy.set(r.friend.id, r.title.externalId);
  const all = friends.data?.friends ?? [];
  const list = [...all.filter((f) => reelBy.has(f.id)), ...all.filter((f) => !reelBy.has(f.id))];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.friendsRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={topic === 'sports' ? "Post the game you're watching" : "Post what you're watching"}
        onPress={() => router.push(topic === 'sports' ? '/share-sports' : '/share')}
        style={styles.story}
      >
        <View style={styles.storyRingPlain}>
          <Avatar name={profile.data?.displayName ?? 'You'} url={profile.data?.avatarUrl} size={58} />
          <View style={styles.storyPlus}>
            <Ionicons name="add" size={14} color="#FFFFFF" />
          </View>
        </View>
        <Text style={styles.storyName} numberOfLines={1}>
          You
        </Text>
      </Pressable>
      {list.map((f) => (
        <FriendBubble key={f.id} person={f} reelStart={reelBy.get(f.id)} />
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="Find friends" onPress={() => router.push('/find')} style={styles.story}>
        <View style={[styles.storyRingPlain, styles.storyAdd]}>
          <Ionicons name="person-add-outline" size={22} color={colors.textMuted} />
        </View>
        <Text style={styles.storyName}>Find</Text>
      </Pressable>
    </ScrollView>
  );
}

function FriendBubble({ person, reelStart }: { person: Person; reelStart?: string }) {
  const first = person.name.split(/\s+/)[0] ?? person.name;
  const avatar = <Avatar name={person.name} url={person.avatarUrl} size={58} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={reelStart ? `Play ${person.name}'s reel` : `Open ${person.name}'s profile`}
      onPress={() =>
        reelStart
          ? router.push({ pathname: '/reels', params: { mode: 'friends', start: reelStart } })
          : router.push({ pathname: '/person', params: { id: person.id } })
      }
      style={styles.story}
    >
      {reelStart ? (
        <View style={styles.storyRing}>
          <View style={styles.storyGap}>{avatar}</View>
        </View>
      ) : (
        <View style={styles.storyRingPlain}>{avatar}</View>
      )}
      <Text style={styles.storyName} numberOfLines={1}>
        {first}
      </Text>
    </Pressable>
  );
}

function ReelStrip() {
  const { reels } = useReels('you');
  const friendReels = useReels('friends').reels;
  const strip = [...friendReels.slice(0, 3), ...reels].slice(0, 10);
  if (!strip.length) return null;
  return (
    <View style={styles.strip}>
      <FocusRow style={styles.stripHead}>
        <Text style={styles.stripTitle}>Reels</Text>
        <Pressable onPress={() => router.push('/reels')} hitSlop={8}>
          <Text style={styles.link}>See all</Text>
        </Pressable>
      </FocusRow>
      {/* Down from See all, on the far right, lands on the tiles. */}
      <FocusRow>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripList}>
          {strip.map((r, i) => (
            <Pressable
              key={`${r.title.kind}:${r.title.externalId}`}
              accessibilityRole="button"
              accessibilityLabel={`Play ${r.title.name} trailer`}
              onPress={() =>
                router.push({
                  pathname: '/reels',
                  params: {
                    mode: i < Math.min(3, friendReels.length) ? 'friends' : 'you',
                    start: r.title.externalId,
                  },
                })
              }
              style={styles.reelTile}
            >
              {pickPoster(r.title, 'w185') ? <Image source={pickPoster(r.title, 'w185')} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              <View style={styles.reelPlay}>
                <Ionicons name="play" size={16} color="#fff" />
              </View>
              {r.friend ? (
                <View style={styles.reelFriend}>
                  <Avatar name={r.friend.name} url={r.friend.avatarUrl} size={22} />
                </View>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      </FocusRow>
    </View>
  );
}

/** The three feeds: everything, just shows and films, just sports. */
const TOPICS: { id: FeedTopic; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'shows', label: 'Shows & movies' },
  { id: 'sports', label: 'Sports' },
];

function Feed() {
  const [scope, setScope] = useState<FeedScope>('friends');
  const [topic, setTopic] = useState<FeedTopic>('all');
  const feed = useFeed(scope, topic);
  // Friends' Loved it taps, as small grouped cards between posts (Friends view, not the sports feed).
  const showLoves = scope === 'friends' && topic !== 'sports';
  const loves = useFriendLoves(showLoves);
  const items = feed.isSuccess ? mixFeed(feed.data, showLoves ? (loves.data ?? []) : []) : [];
  const friends = useFriends();
  const noFriends = friends.isSuccess && friends.data.friends.length === 0;
  // Pulling down reloads everything on this screen, not just the posts,
  // so a friend added on the website shows up here too.
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await queryClient.refetchQueries({ type: 'active' });
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <FlatList
      data={items}
      keyExtractor={(i) => (i.kind === 'post' ? i.post.id : i.group.key)}
      contentContainerStyle={styles.feed}
      refreshing={refreshing}
      onRefresh={refresh}
      ListHeaderComponent={
        <View>
          {!realTV ? <FriendsRow topic={topic} /> : null}
          <FocusRow style={styles.topics} accessibilityRole="tablist">
            {TOPICS.map((t) => (
              <Chip key={t.id} label={t.label} on={topic === t.id} onPress={() => setTopic(t.id)} />
            ))}
          </FocusRow>
          {topic === 'all' ? (
            <View style={[styles.compose, depth.card]}>
              <Pressable accessibilityRole="button" onPress={() => router.push('/share')} style={styles.composeTap}>
                <Ionicons name="sparkles" size={18} color={colors.accent} />
                <Text style={styles.composeText} numberOfLines={1}>
                  Post
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Post a show or movie" onPress={() => router.push('/share')} style={[styles.composeButton, styles.composeSecond]}>
                <Ionicons name="film-outline" size={15} color={colors.text} />
                <Text style={[styles.composeButtonText, styles.composeSecondText]}>Show</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Post a game" onPress={() => router.push('/share-sports')} style={styles.composeButton}>
                <Ionicons name="football-outline" size={15} color={colors.background} />
                <Text style={styles.composeButtonText}>Game</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => router.push(topic === 'sports' ? '/share-sports' : '/share')} style={[styles.compose, depth.card]}>
              <Ionicons name={topic === 'sports' ? 'football-outline' : 'sparkles'} size={18} color={colors.accent} />
              <Text style={styles.composeText}>{topic === 'sports' ? 'What game are you watching?' : 'What are you watching?'}</Text>
              <View style={styles.composeButton}>
                <Text style={styles.composeButtonText}>Post</Text>
              </View>
            </Pressable>
          )}
          {topic !== 'sports' ? <ReelStrip /> : null}
          {scope === 'friends' ? <SuggestionStrip /> : null}
          <FocusRow style={styles.scopes}>
            <FocusButton label="Friends" size="small" variant={scope === 'friends' ? 'primary' : 'ghost'} onPress={() => setScope('friends')} />
            <FocusButton label="Everyone" size="small" variant={scope === 'everyone' ? 'primary' : 'ghost'} onPress={() => setScope('everyone')} />
          </FocusRow>
          {feed.error ? <Notice text={errorText(feed.error)} tone="error" /> : null}
          {feed.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
        </View>
      }
      renderItem={({ item }) => (item.kind === 'post' ? <PostCard post={item.post} /> : <LovesCard loves={item.group} />)}
      ListEmptyComponent={
        feed.isSuccess ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {topic === 'sports' && !noFriends ? 'No sports posts yet' : scope === 'everyone' ? 'No public posts yet' : noFriends ? 'Add your friends' : 'Nothing here yet'}
            </Text>
            <Text style={styles.emptyText}>
              {topic === 'sports' && !noFriends
                ? 'Share the game you are watching, or a team, and talk it over with friends. Only games and teams go in this feed.'
                : scope === 'everyone'
                ? 'Posts shared with everyone on Couch Club show up here. Be the first: pick "Everyone on Couch Club" when you post.'
                : noFriends
                ? 'Find friends to see what they are watching and what they recommend.'
                : 'Share what you are watching, or wait for your friends to post.'}
            </Text>
            {noFriends && scope === 'friends' ? <FocusButton label="Find friends" variant="primary" onPress={() => router.push('/find')} style={styles.emptyButton} /> : null}
          </View>
        ) : undefined
      }
    />
  );
}

function Groups() {
  const groups = useGroups();
  const unread = useUnreadGroups();
  return (
    <FlatList
      data={groups.data ?? []}
      keyExtractor={(g) => g.id}
      contentContainerStyle={styles.feed}
      ListHeaderComponent={
        <View>
          <Text style={styles.help}>Private groups: only the people in them see the shows and chat.</Text>
          <FocusButton label="+ New group" variant="primary" onPress={() => router.push('/group/new')} style={styles.newGroup} />
          {groups.error ? <Notice text={errorText(groups.error)} tone="error" /> : null}
          {groups.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        </View>
      }
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/group/[id]', params: { id: item.id } })} style={styles.groupRow}>
          <View style={styles.groupIcon}>
            <Text style={styles.groupInitial}>{item.name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.grow}>
            <Text style={styles.titleName}>{item.name}</Text>
            <Text style={styles.muted}>
              {item.members.length} {item.members.length === 1 ? 'member' : 'members'}
            </Text>
          </View>
          <UnreadBadge count={unread.byGroup[item.id] ?? 0} />
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      )}
      ListEmptyComponent={groups.isSuccess ? <Text style={styles.help}>No groups yet. Make one for movie night or your family.</Text> : undefined}
    />
  );
}

const pad = isTV ? spacing.xl : spacing.md;

const styles = themed(() => ({
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  composeTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: 54 },
  composeSecond: { backgroundColor: colors.surfaceRaised, marginRight: 4 },
  composeSecondText: { color: colors.text },
  scopes: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.xs },
  screen: { flex: 1 },
  pad: { paddingHorizontal: pad },
  grow: { flex: 1 },
  findButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: isTV ? 44 : 34,
    paddingHorizontal: isTV ? 16 : 10,
    borderRadius: isTV ? 22 : 17,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  iconOnly: { width: isTV ? 44 : 34, paddingHorizontal: 0, justifyContent: 'center' },
  findText: { color: colors.text, fontSize: isTV ? 17 : 13, fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: colors.accent,
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: '800',
    minWidth: 18,
    textAlign: 'center',
    borderRadius: 9,
    overflow: 'hidden',
    paddingHorizontal: 4,
  },
  segments: {
    flexDirection: 'row',
    maxWidth: isTV ? 560 : undefined,
    marginHorizontal: pad,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    borderRadius: 999,
    padding: 4,
    marginBottom: spacing.sm,
  },
  segment: {
    flex: 1,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  segmentOn: { backgroundColor: colors.text },
  segmentText: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
  segmentTextOn: { color: colors.background },
  strip: { marginBottom: spacing.md },
  stripHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  stripTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  link: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  // Room for the TV's highlight around a tile, which the row would otherwise cut off.
  stripList: realTV ? { gap: spacing.md, padding: 14 } : { gap: spacing.sm },
  reelTile: {
    width: 92,
    height: 150,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  reelPlay: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reelFriend: {
    position: 'absolute',
    top: 6,
    left: 6,
    borderWidth: 2,
    borderColor: colors.background,
    borderRadius: 13,
  },
  feed: { paddingHorizontal: pad, paddingBottom: spacing.xl, gap: spacing.lg, ...feedColumn },
  compose: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingLeft: spacing.md,
    paddingRight: 6,
    height: 54,
    marginBottom: spacing.md,
  },
  composeText: { flex: 1, color: colors.textMuted, fontSize: 15 },
  composeButton: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text,
  },
  composeButtonText: { color: colors.background, fontWeight: '800', fontSize: 15 },
  friendsRow: {
    gap: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  story: { alignItems: 'center', width: 70 },
  storyRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2.5,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyGap: {
    padding: 2,
    borderRadius: 32,
    backgroundColor: colors.background,
  },
  storyRingPlain: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyAdd: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
  },
  storyPlus: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    maxWidth: 70,
  },
  empty: { paddingTop: spacing.lg },
  emptyTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15,
    marginTop: spacing.sm,
    lineHeight: 21,
  },
  emptyButton: { marginTop: spacing.md, alignSelf: 'flex-start' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardLine: { color: colors.textMuted, fontSize: 14 },
  bold: { color: colors.text, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13 },
  headline: { color: colors.text, fontSize: 17, fontWeight: '800' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  titleCard: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 12,
    padding: spacing.sm,
    alignItems: 'center',
  },
  titleName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  tags: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  tag: {
    color: colors.teal,
    backgroundColor: colors.successSurface,
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  tagRec: { color: colors.accent, backgroundColor: colors.dangerSurface },
  cardActions: { flexDirection: 'row', gap: spacing.lg, paddingTop: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  newGroup: { alignSelf: 'flex-start', marginVertical: spacing.md },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: spacing.md,
  },
  groupIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1F6B5E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupInitial: { color: '#FFFFFF', fontWeight: '900', fontSize: 18 },
}));
