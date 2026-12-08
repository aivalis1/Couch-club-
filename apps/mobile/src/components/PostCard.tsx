import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { PickPoster } from '@/components/PickPoster';
import { timeAgo, usePostActions, type Post } from '@/lib/friendsApi';
import { openTitle } from '@/lib/openTitle';
import { colors, spacing, themed } from '@/lib/theme';

/** One feed post: who, what they're watching or recommend, and like, comment, save and share. */
export function PostCard({ post, onComment }: { post: Post; onComment?: () => void }) {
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={post.comments ? `Comments, ${post.comments}` : 'Comment'}
          onPress={onComment ?? (() => router.push({ pathname: '/post', params: { id: post.id } }))}
          style={styles.action}
        >
          <Ionicons name="chatbubble-outline" size={19} color={colors.textMuted} />
          <Text style={styles.muted}>{post.comments || 'Comment'}</Text>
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

const styles = themed(() => ({
  grow: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: spacing.md, gap: spacing.sm },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardLine: { color: colors.textMuted, fontSize: 14 },
  bold: { color: colors.text, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13 },
  headline: { color: colors.text, fontSize: 17, fontWeight: '800' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  titleCard: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.surfaceRaised, borderRadius: 12, padding: spacing.sm, alignItems: 'center' },
  titleName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  tags: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  tag: { color: colors.teal, backgroundColor: colors.successSurface, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  tagRec: { color: colors.accent, backgroundColor: colors.dangerSurface },
  cardActions: { flexDirection: 'row', gap: spacing.lg, paddingTop: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
}));
