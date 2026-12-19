import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';

import { Avatar } from '@/components/Avatar';
import { PickPoster } from '@/components/PickPoster';
import { SportsMedia } from '@/components/PostCard';
import { sportsSubject, useMe, type PostGame } from '@/lib/friendsApi';
import type { SharedPost } from '@/lib/messagesApi';
import { openTitle } from '@/lib/openTitle';
import type { Team } from '@/lib/sportsApi';
import { colors, spacing, themed } from '@/lib/theme';
import type { PickTitle } from '@/lib/watch';

/**
 * The show, the game, or the post, inside a message. A shared post shows who
 * posted it; tap them to open their profile and add them as a friend. A game
 * opens its page (where to watch it).
 */
export function SharedItem({ title, post, game, team }: { title?: PickTitle; post?: SharedPost; game?: PostGame; team?: Team }) {
  const me = useMe();
  if (!title && !post && !game && !team) return null;
  const sports = post?.topic === 'sports';
  const verb = sports ? (post!.game ? (post!.watching ? `is watching ${sportsSubject(post!)}` : `is talking about ${sportsSubject(post!)}`) : `posted about ${sportsSubject(post!)}`) : post ? (post.watching && post.recommend ? 'is watching and recommends' : post.watching ? 'is watching' : 'recommends') : '';
  const openAuthor = () => (post?.author.id === me ? router.push('/profile') : router.push({ pathname: '/person', params: { id: post!.author.id } }));
  return (
    <View style={styles.card}>
      {post ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${post.author.name}'s profile`} onPress={openAuthor} style={styles.author}>
          <Avatar name={post.author.name} url={post.author.avatarUrl} size={24} />
          <Text style={styles.authorText} numberOfLines={2}>
            <Text style={styles.bold}>{post.author.name}</Text> {verb}
          </Text>
        </Pressable>
      ) : null}
      {post?.headline ? <Text style={styles.headline}>{post.headline}</Text> : null}
      {post?.body ? (
        <Text style={styles.body} numberOfLines={4}>
          {post.body}
        </Text>
      ) : null}
      {sports ? <SportsMedia game={post!.game} team={post!.team} compact /> : game || team ? <SportsMedia game={game} team={team} compact /> : null}
      {title ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title.name}`} onPress={() => openTitle(title)} style={styles.title}>
          <PickPoster title={title} width={52} onPress={() => openTitle(title)} />
          <View style={styles.grow}>
            <Text style={styles.titleName} numberOfLines={2}>
              {title.name}
            </Text>
            <Text style={styles.muted}>{[title.year, title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  card: { backgroundColor: colors.surfaceRaised, borderRadius: 16, padding: spacing.sm, gap: 6, minWidth: 220 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  authorText: { color: colors.textMuted, fontSize: 13, flexShrink: 1 },
  bold: { color: colors.text, fontWeight: '800' },
  headline: { color: colors.text, fontSize: 15, fontWeight: '800' },
  body: { color: colors.text, fontSize: 14, lineHeight: 19 },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  titleName: { color: colors.text, fontWeight: '800', fontSize: 15 },
  muted: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
}));
