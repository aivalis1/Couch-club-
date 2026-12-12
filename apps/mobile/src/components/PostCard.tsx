import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';

import { Avatar } from '@/components/Avatar';
import { timeAgo, usePostActions, type Post } from '@/lib/friendsApi';
import { openTitle } from '@/lib/openTitle';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { backdropUrl, pickPoster } from '@/lib/watch';
import { bigScreen, realTV, siteLayout } from '@/lib/layout';

const isTV = bigScreen;

/**
 * One feed post, like a social post: who and when, what they said, a big
 * rounded picture of the show, then like, comment, share and save.
 */
export function PostCard({ post, onComment }: { post: Post; onComment?: () => void }) {
  const actions = usePostActions();
  const verb = post.watching && post.recommend ? 'is watching and recommends' : post.watching ? 'is watching' : 'recommends';
  const art = backdropUrl(post.title.backdropPath) ?? pickPoster(post.title, 'w500');
  const meta = [post.title.year, post.title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ');
  const comment = onComment ?? (() => router.push({ pathname: '/post', params: { id: post.id } }));
  // The paper plane sends the post to friends (in Messages) or to a group (in its chat).
  const share = () =>
    router.push({
      pathname: '/send',
      params: {
        post: post.id,
        kind: post.title.kind,
        id: post.title.externalId,
        name: post.title.name,
        poster: post.title.posterPath ?? '',
        year: post.title.year ? String(post.title.year) : '',
      },
    });

  return (
    <View style={[styles.card, depth.card]}>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${post.mine ? 'your' : `${post.author.name}'s`} profile`}
          onPress={() => (post.mine ? router.push('/profile') : router.push({ pathname: '/person', params: { id: post.author.id } }))}
          style={styles.who}
        >
          <Avatar name={post.author.name} url={post.author.avatarUrl} size={42} />
          <View style={styles.grow}>
            <Text style={styles.name} numberOfLines={1}>
              {post.mine ? 'You' : post.author.name}
            </Text>
            <Text style={styles.muted} numberOfLines={1}>
              {verb} · {timeAgo(post.createdAt)}
              {post.isPublic ? ' · 🌐 Public' : ' · 👥 Friends only'}
            </Text>
          </View>
        </Pressable>
        {!post.mine ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Report or block"
            hitSlop={8}
            onPress={() => router.push({ pathname: '/report', params: { kind: 'post', id: post.id, userId: post.author.id, name: post.author.name } })}
            style={styles.iconButton}
          >
            <Ionicons name="flag-outline" size={17} color={colors.textMuted} />
          </Pressable>
        ) : null}
        {post.mine ? (
          <Pressable accessibilityLabel="Delete post" hitSlop={8} onPress={() => actions.remove.mutate(post)} style={styles.iconButton}>
            <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {post.headline ? <Text style={styles.headline}>{post.headline}</Text> : null}
      {post.body ? <Text style={styles.body}>{post.body}</Text> : null}

      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${post.title.name}`} onPress={() => openTitle(post.title)} style={styles.media}>
        {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
        <LinearGradient colors={['rgba(11,13,17,0)', 'rgba(11,13,17,0.85)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.tags}>
          {post.watching ? <Text style={[styles.tag, styles.tagWatching]}>● WATCHING</Text> : null}
          {post.recommend ? <Text style={[styles.tag, styles.tagRec]}>♥ RECOMMENDS</Text> : null}
        </View>
        <View style={styles.mediaText}>
          <Text style={styles.mediaTitle} numberOfLines={2}>
            {post.title.name}
          </Text>
          {meta ? <Text style={styles.mediaMeta}>{meta}</Text> : null}
        </View>
      </Pressable>

      <View style={styles.bar}>
        <View style={styles.counts}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={post.likedByMe ? 'Unlike' : 'Like'}
            onPress={() => actions.toggleLike.mutate(post)}
            style={styles.count}
          >
            <Ionicons name={post.likedByMe ? 'heart' : 'heart-outline'} size={20} color={post.likedByMe ? '#FF6B5E' : colors.text} />
            <Text style={styles.countText}>{post.likes}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={post.comments ? `Comments, ${post.comments}` : 'Comment'}
            onPress={comment}
            style={styles.count}
          >
            <Ionicons name="chatbubble-outline" size={19} color={colors.text} />
            <Text style={styles.countText}>{post.comments}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Send to friends or a group" onPress={share} style={styles.count}>
            <Ionicons name="paper-plane-outline" size={19} color={colors.text} />
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Save" onPress={() => openTitle(post.title)} style={styles.save} hitSlop={6}>
          <Ionicons name="bookmark-outline" size={20} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  grow: { flex: 1 },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    padding: spacing.sm + 4,
    gap: spacing.sm + 2,
    borderWidth: colors.scheme === 'dark' ? 1 : 0,
    borderColor: colors.border,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  name: { color: colors.text, fontWeight: '800', fontSize: siteLayout ? 18 : 15 },
  muted: { color: colors.textMuted, fontSize: siteLayout ? 15 : 13, marginTop: 1 },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  headline: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    paddingHorizontal: 4,
  },
  body: {
    color: colors.text,
    fontSize: siteLayout ? 18 : 15,
    lineHeight: siteLayout ? 25 : 21,
    paddingHorizontal: 4,
  },
  // In a browser the picture keeps the shape of a TV screen instead of a thin strip.
  media: {
    ...(siteLayout ? { aspectRatio: 16 / 9 } : { height: isTV ? 360 : 230 }),
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#1E2430',
    justifyContent: 'flex-end',
  },
  tags: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    gap: 6,
  },
  tag: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  tagWatching: { backgroundColor: 'rgba(15,140,112,0.9)' },
  tagRec: { backgroundColor: 'rgba(214,62,51,0.9)' },
  mediaText: { padding: spacing.md },
  mediaTitle: {
    color: '#FFFFFF',
    fontSize: isTV ? 30 : 21,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  mediaMeta: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    marginTop: 2,
    fontWeight: '600',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 999,
    paddingHorizontal: 6,
    height: 42,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 42,
  },
  countText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  save: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
}));
