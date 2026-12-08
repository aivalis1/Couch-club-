import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { PickPoster } from '@/components/PickPoster';
import { TabHeader } from '@/components/TabHeader';
import { useAuth } from '@/lib/auth';
import { timeAgo, useFeed, useFriends, useGroups, usePostActions, type Post } from '@/lib/friendsApi';
import { openTitle } from '@/lib/openTitle';
import { useReels } from '@/lib/reels';
import { colors, spacing } from '@/lib/theme';
import { pickPoster } from '@/lib/watch';

const isTV = Platform.isTV;
type Segment = 'feed' | 'groups';

// The TV opens on Home (Watch); Friends is one press away in the rail.
let tvLanded = false;

/** Friends: the feed of what friends are watching and recommend, Reels, and private groups. */
export default function Friends() {
  const { configured } = useAuth();
  const [segment, setSegment] = useState<Segment>('feed');
  const friends = useFriends();
  const incoming = friends.data?.incoming.length ?? 0;
  if (isTV && !tvLanded) {
    tvLanded = true;
    return <Redirect href="/watch" />;
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader
        title="Friends"
        right={
          <Pressable accessibilityRole="button" accessibilityLabel="Find friends" onPress={() => router.push('/find')} hitSlop={8} style={styles.findButton}>
            <Ionicons name="person-add" size={22} color={colors.text} />
            {incoming ? <Text style={styles.badge}>{incoming}</Text> : null}
          </Pressable>
        }
      />
      <View style={styles.segments}>
        <SegmentButton label="Feed" on={segment === 'feed'} onPress={() => setSegment('feed')} />
        {!isTV ? <SegmentButton label="Reels" icon="play" on={false} onPress={() => router.push('/reels')} /> : null}
        <SegmentButton label="Groups" on={segment === 'groups'} onPress={() => setSegment('groups')} />
      </View>
      {!configured ? (
        <View style={styles.pad}>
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

function SegmentButton({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: 'play' }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.segment, on && styles.segmentOn]}>
      {icon ? <Ionicons name={icon} size={14} color={on ? colors.background : '#CFCBE6'} /> : null}
      <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{label}</Text>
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
      <View style={styles.stripHead}>
        <Text style={styles.stripTitle}>Reels</Text>
        <Pressable onPress={() => router.push('/reels')} hitSlop={8}>
          <Text style={styles.link}>See all</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripList}>
        {strip.map((r, i) => (
          <Pressable
            key={`${r.title.kind}:${r.title.externalId}`}
            accessibilityRole="button"
            accessibilityLabel={`Play ${r.title.name} trailer`}
            onPress={() => router.push({ pathname: '/reels', params: { mode: i < Math.min(3, friendReels.length) ? 'friends' : 'you', start: r.title.externalId } })}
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
    </View>
  );
}

function Feed() {
  const feed = useFeed();
  const friends = useFriends();
  const noFriends = friends.isSuccess && friends.data.friends.length === 0;
  return (
    <FlatList
      data={feed.data ?? []}
      keyExtractor={(p) => p.id}
      contentContainerStyle={styles.feed}
      refreshing={feed.isRefetching}
      onRefresh={() => feed.refetch()}
      ListHeaderComponent={
        <View>
          {!isTV ? <ReelStrip /> : null}
          <Pressable accessibilityRole="button" onPress={() => router.push('/share')} style={styles.compose}>
            <Text style={styles.composeText}>What are you watching?</Text>
            <Text style={styles.composeButton}>Post</Text>
          </Pressable>
          {feed.error ? <Notice text={errorText(feed.error)} tone="error" /> : null}
          {feed.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
        </View>
      }
      renderItem={({ item }) => <PostCard post={item} />}
      ListEmptyComponent={
        feed.isSuccess ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{noFriends ? 'Add your friends' : 'Nothing here yet'}</Text>
            <Text style={styles.emptyText}>
              {noFriends
                ? 'Find friends to see what they are watching and what they recommend.'
                : 'Share what you are watching, or wait for your friends to post.'}
            </Text>
            {noFriends ? <FocusButton label="Find friends" variant="primary" onPress={() => router.push('/find')} style={styles.emptyButton} /> : null}
          </View>
        ) : undefined
      }
    />
  );
}

function PostCard({ post }: { post: Post }) {
  const actions = usePostActions();
  const verb = post.watching && post.recommend ? 'is watching and recommends' : post.watching ? 'is watching' : 'recommends';
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Avatar name={post.author.name} url={post.author.avatarUrl} size={38} />
        <View style={styles.grow}>
          <Text style={styles.cardLine} numberOfLines={2}>
            <Text style={styles.bold}>{post.mine ? 'You' : post.author.name}</Text> {verb}
          </Text>
          <Text style={styles.muted}>{timeAgo(post.createdAt)}</Text>
        </View>
        {post.mine ? (
          <Pressable accessibilityLabel="Delete post" hitSlop={8} onPress={() => actions.remove.mutate(post)}>
            <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {post.headline ? <Text style={styles.headline}>{post.headline}</Text> : null}
      {post.body ? <Text style={styles.body}>{post.body}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => openTitle(post.title)} style={styles.titleCard}>
        <PickPoster title={post.title} width={64} onPress={() => openTitle(post.title)} />
        <View style={styles.grow}>
          <Text style={styles.titleName} numberOfLines={2}>
            {post.title.name}
          </Text>
          <Text style={styles.muted}>{[post.title.year, post.title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ')}</Text>
          <View style={styles.tags}>
            {post.watching ? <Text style={styles.tag}>WATCHING NOW</Text> : null}
            {post.recommend ? <Text style={[styles.tag, styles.tagRec]}>RECOMMENDS</Text> : null}
          </View>
        </View>
      </Pressable>
      <View style={styles.cardActions}>
        <Pressable accessibilityRole="button" accessibilityLabel={post.likedByMe ? 'Unlike' : 'Like'} onPress={() => actions.toggleLike.mutate(post)} style={styles.action}>
          <Ionicons name={post.likedByMe ? 'heart' : 'heart-outline'} size={20} color={post.likedByMe ? '#FF6B8A' : colors.textMuted} />
          <Text style={styles.muted}>{post.likes || ''}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => openTitle(post.title)} style={styles.action}>
          <Ionicons name="bookmark-outline" size={19} color={colors.textMuted} />
          <Text style={styles.muted}>Save</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: '/share', params: { kind: post.title.kind, id: post.title.externalId, name: post.title.name, poster: post.title.posterPath ?? '', year: post.title.year ? String(post.title.year) : '' } })
          }
          style={styles.action}
        >
          <Ionicons name="paper-plane-outline" size={19} color={colors.textMuted} />
          <Text style={styles.muted}>Share</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Groups() {
  const groups = useGroups();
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
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      )}
      ListEmptyComponent={groups.isSuccess ? <Text style={styles.help}>No groups yet. Make one for movie night or your family.</Text> : undefined}
    />
  );
}

const pad = isTV ? spacing.xl : spacing.md;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: pad },
  grow: { flex: 1 },
  findButton: { padding: 4 },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: colors.accent,
    color: colors.background,
    fontSize: 11,
    fontWeight: '800',
    minWidth: 18,
    textAlign: 'center',
    borderRadius: 9,
    overflow: 'hidden',
    paddingHorizontal: 4,
  },
  segments: { flexDirection: 'row', marginHorizontal: pad, backgroundColor: colors.surface, borderRadius: 12, padding: 4, marginBottom: spacing.sm },
  segment: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  segmentOn: { backgroundColor: colors.accent },
  segmentText: { color: '#CFCBE6', fontWeight: '700', fontSize: 14 },
  segmentTextOn: { color: colors.background },
  strip: { marginBottom: spacing.md },
  stripHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  stripTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  link: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  stripList: { gap: spacing.sm },
  reelTile: { width: 92, height: 150, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.accent },
  reelPlay: { position: 'absolute', left: 6, bottom: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  reelFriend: { position: 'absolute', top: 6, left: 6, borderWidth: 2, borderColor: colors.background, borderRadius: 13 },
  feed: { paddingHorizontal: pad, paddingBottom: spacing.xl, gap: spacing.md },
  compose: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, marginBottom: spacing.sm },
  composeText: { flex: 1, color: colors.textMuted, fontSize: 15 },
  composeButton: { color: colors.background, backgroundColor: colors.accent, fontWeight: '800', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, overflow: 'hidden' },
  empty: { paddingTop: spacing.lg },
  emptyTitle: { color: colors.text, fontSize: 22, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: 15, marginTop: spacing.sm, lineHeight: 21 },
  emptyButton: { marginTop: spacing.md, alignSelf: 'flex-start' },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: spacing.md, gap: spacing.sm },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardLine: { color: colors.textMuted, fontSize: 14 },
  bold: { color: colors.text, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13 },
  headline: { color: colors.text, fontSize: 17, fontWeight: '800' },
  body: { color: '#DCD9EE', fontSize: 15, lineHeight: 21 },
  titleCard: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.surfaceRaised, borderRadius: 12, padding: spacing.sm, alignItems: 'center' },
  titleName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  tags: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  tag: { color: '#8FE3C8', backgroundColor: '#1D3A33', fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  tagRec: { color: colors.accent, backgroundColor: '#3A2E1A' },
  cardActions: { flexDirection: 'row', gap: spacing.lg, paddingTop: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  newGroup: { alignSelf: 'flex-start', marginVertical: spacing.md },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md },
  groupIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#5B4BC4', alignItems: 'center', justifyContent: 'center' },
  groupInitial: { color: colors.text, fontWeight: '900', fontSize: 18 },
});
