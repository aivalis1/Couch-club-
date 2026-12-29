import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';

import { Avatar } from '@/components/Avatar';
import { TeamBadge, openGame } from '@/components/GameCard';
import { sportsSubject, timeAgo, usePostActions, type Post, type PostGame } from '@/lib/friendsApi';
import { openTeam } from '@/lib/openTeam';
import { openTitle } from '@/lib/openTitle';
import { useLatestGame } from '@/lib/gameScores';
import { kickoffLabel, scoreLine } from '@/lib/sportsApi';
import type { Team } from '@/lib/sportsApi';
import { colors, depth, spacing, themed } from '@/lib/theme';
import { backdropUrl, pickPoster, type PickTitle } from '@/lib/watch';
import { useMarks, useTitleActions } from '@/lib/watchApi';
import { bigScreen, realTV, siteLayout } from '@/lib/layout';

const isTV = bigScreen;

/**
 * One feed post, like a social post: who and when, what they said, a big
 * rounded picture of the show, then like, comment, share and save.
 */
export function PostCard({ post, onComment }: { post: Post; onComment?: () => void }) {
  const game = useLatestGame(post.game);
  const actions = usePostActions();
  const title = post.title;
  const verb = sportsVerb(post) ?? (post.watching && post.recommend ? 'is watching and recommends' : post.watching ? 'is watching' : 'recommends');
  const art = title ? (backdropUrl(title.backdropPath) ?? pickPoster(title, 'w500')) : undefined;
  const meta = title ? [title.year, title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · ') : '';
  const comment = onComment ?? (() => router.push({ pathname: '/post', params: { id: post.id } }));
  // The paper plane shares what the post is about on social media, or sends the post to friends (in Messages) or a group (in its chat).
  const share = () =>
    router.push({
      pathname: '/send',
      params: title
        ? {
            post: post.id,
            kind: title.kind,
            id: title.externalId,
            name: title.name,
            poster: title.posterPath ?? '',
            year: title.year ? String(title.year) : '',
          }
        : { post: post.id },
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

      {post.topic === 'sports' ? <SportsMedia game={post.game} team={post.team} watching={post.watching} /> : null}

      {title ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title.name}`} onPress={() => openTitle(title)} style={styles.media}>
          {art ? <Image source={art} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : null}
          <LinearGradient colors={['rgba(11,13,17,0)', 'rgba(11,13,17,0.85)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.tags}>
            {post.watching ? <Text style={[styles.tag, styles.tagWatching]}>● WATCHING</Text> : null}
            {post.recommend ? <Text style={[styles.tag, styles.tagRec]}>♥ RECOMMENDS</Text> : null}
          </View>
          <View style={styles.mediaText}>
            <Text style={styles.mediaTitle} numberOfLines={2}>
              {title.name}
            </Text>
            {meta ? <Text style={styles.mediaMeta}>{meta}</Text> : null}
          </View>
        </Pressable>
      ) : null}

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
          <Pressable accessibilityRole="button" accessibilityLabel="Share, or send to friends" onPress={share} style={styles.count}>
            <Ionicons name="paper-plane-outline" size={19} color={colors.text} />
          </Pressable>
        </View>
        {title ? (
          <SaveButton title={title} />
        ) : game ? (
          <Pressable accessibilityRole="button" accessibilityLabel={game.status === 'final' ? 'See the result' : 'Where to watch this game'} onPress={() => openGame(game)} style={styles.save} hitSlop={6}>
            <Ionicons name="tv-outline" size={20} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** The bookmark on a post: puts the show on your Watchlist, or takes it off. Filled when it's saved. */
function SaveButton({ title }: { title: PickTitle }) {
  const marks = useMarks(title);
  const { setSaved } = useTitleActions();
  // Fills in as soon as it's tapped, and goes back if saving fails.
  const saved = setSaved.isPending ? setSaved.variables.saved : marks.saved;
  return (
    <View style={styles.saveArea}>
      {setSaved.isError ? <Text style={styles.saveError}>{"Couldn't save. Try again."}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `Take ${title.name} off your saved shows` : `Save ${title.name}`}
        // Ignored while saving, not disabled: a disabled button drops the TV remote's place.
        onPress={() => {
          if (!setSaved.isPending) setSaved.mutate({ title, saved: !marks.saved });
        }}
        style={styles.save}
        hitSlop={6}
      >
        <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={20} color={saved ? colors.accent : colors.text} />
      </Pressable>
    </View>
  );
}

/** "is watching", "is talking about", "posted about Olympiacos": the line under a sports post's author. */
function sportsVerb(post: Post): string | undefined {
  if (post.topic !== 'sports') return undefined;
  if (post.game) return post.watching ? `is watching ${sportsSubject(post)}` : `is talking about ${sportsSubject(post)}`;
  return `posted about ${sportsSubject(post)}`;
}

/**
 * The big picture of a sports post: the game (both badges, the score or kick-off,
 * the league) or the team. The score keeps up with the game while it's on screen. Tapping a game opens where to watch it; a team, its page.
 */
export function SportsMedia({ game: posted, team, watching, compact }: { game?: PostGame; team?: Team; watching?: boolean; compact?: boolean }) {
  const game = useLatestGame(posted);
  if (game) {
    const live = game.status === 'live';
    const score = game.status === 'final' || live ? scoreLine(game) : undefined;
    const when = live ? `● LIVE${game.clock ? ` · ${game.clock}` : ''}` : game.status === 'final' ? 'Full time' : game.status === 'postponed' ? 'Postponed' : kickoffLabel(game.startsAt);
    const badge = compact ? 34 : isTV ? 84 : 56;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${game.homeTeamName} versus ${game.awayTeamName}, ${score ? `${score}, ` : ''}${game.status === 'final' ? 'see the result' : 'where to watch'}`}
        onPress={() => openGame(game)}
        style={[styles.sportsMedia, compact && styles.sportsCompact]}
      >
        <LinearGradient colors={['#123B2E', '#0B1A24']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {!compact ? (
          <View style={styles.tags}>
            {watching && game.status !== 'final' ? <Text style={[styles.tag, styles.tagWatching]}>● WATCHING</Text> : null}
            <Text style={[styles.tag, styles.tagSports]}>SPORTS</Text>
          </View>
        ) : null}
        <View style={styles.sportsTop}>
          <Text style={[styles.sportsWhen, live && styles.sportsLive]}>{when}</Text>
          {game.leagueName ? (
            <Text style={styles.sportsLeague} numberOfLines={1}>
              {game.leagueName}
            </Text>
          ) : null}
        </View>
        <View style={styles.sportsTeams}>
          <View style={styles.sportsTeam}>
            <TeamBadge url={game.homeBadge} name={game.homeTeamName} size={badge} />
            <Text style={[styles.sportsName, compact && styles.sportsNameSmall]} numberOfLines={2}>
              {game.homeTeamName}
            </Text>
          </View>
          <Text style={[styles.sportsScore, compact && styles.sportsScoreSmall]}>{score ?? 'v'}</Text>
          <View style={styles.sportsTeam}>
            <TeamBadge url={game.awayBadge} name={game.awayTeamName} size={badge} />
            <Text style={[styles.sportsName, compact && styles.sportsNameSmall]} numberOfLines={2}>
              {game.awayTeamName}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  }
  if (!team) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${team.name}`} onPress={() => openTeam(team)} style={[styles.sportsMedia, styles.teamMedia, compact && styles.sportsCompact]}>
      <LinearGradient colors={['#123B2E', '#0B1A24']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {!compact ? (
        <View style={styles.tags}>
          <Text style={[styles.tag, styles.tagSports]}>SPORTS</Text>
        </View>
      ) : null}
      <TeamBadge url={team.badgeUrl} name={team.name} size={compact ? 40 : isTV ? 96 : 64} />
      <View style={styles.grow}>
        <Text style={[styles.mediaTitle, compact && styles.sportsName]} numberOfLines={2}>
          {team.name}
        </Text>
        {team.leagueName || team.sport ? <Text style={styles.mediaMeta}>{[team.leagueName, team.sport].filter(Boolean).join(' · ')}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = themed(() => ({
  sportsMedia: {
    ...(siteLayout ? { aspectRatio: 16 / 7 } : { minHeight: isTV ? 300 : 190 }),
    borderRadius: 22,
    overflow: 'hidden',
    justifyContent: 'center',
    padding: spacing.md,
    paddingTop: 48,
    gap: spacing.sm,
  },
  sportsCompact: { minHeight: 0, aspectRatio: undefined, paddingTop: spacing.sm, padding: spacing.sm, borderRadius: 14 },
  teamMedia: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sportsTop: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  sportsWhen: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },
  sportsLive: { color: '#FF6B5E' },
  sportsLeague: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  sportsTeams: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sportsTeam: { flex: 1, alignItems: 'center', gap: 6 },
  sportsName: { color: '#FFFFFF', fontSize: isTV ? 22 : 16, fontWeight: '800', textAlign: 'center' },
  sportsNameSmall: { fontSize: 13 },
  sportsScore: { color: '#FFFFFF', fontSize: isTV ? 44 : 30, fontWeight: '900', minWidth: 60, textAlign: 'center' },
  sportsScoreSmall: { fontSize: 20, minWidth: 40 },
  tagSports: { backgroundColor: 'rgba(37,99,235,0.9)' },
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
  saveArea: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  saveError: { color: colors.textMuted, fontSize: isTV ? 20 : 13, flexShrink: 1 },
  save: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
}));
