import { Image } from 'expo-image';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/TvPressable';
import { router } from 'expo-router';

import Ionicons from '@expo/vector-icons/Ionicons';

import { useGameReminders } from '@/lib/gameReminders';
import { kickoffLabel, scoreLine, type Fixture } from '@/lib/sportsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

export function TeamBadge({ url, name, size = 32 }: { url?: string; name: string; size?: number }) {
  if (url) return <Image source={url} style={{ width: size, height: size }} contentFit="contain" accessibilityLabel={name} />;
  return (
    <View style={[styles.fallback, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.fallbackText, { fontSize: size * 0.4 }]}>{name.slice(0, 1)}</Text>
    </View>
  );
}

/** One game: both teams, the score or kick-off time, and LIVE when it's on. */
/** Opens a game's page, with where to watch it. */
export function openGame(game: Fixture) {
  router.push({ pathname: '/game', params: { g: JSON.stringify(game) } });
}

export function GameCard({
  game,
  live,
  width,
  onPress,
  clock,
  footer,
}: {
  game: Fixture;
  live?: boolean;
  width?: number;
  onPress?: () => void;
  /** Where a live game is, like "54'" or "Q3 4:12". */
  clock?: string;
  /** Replaces the "Tap to watch" line, like "Watch on Peacock". */
  footer?: string;
}) {
  const score = scoreLine(game);
  const reminded = useGameReminders().data?.[game.externalId] !== undefined && game.status === 'scheduled' && !live;
  const Box = onPress ? Pressable : View;
  return (
    <Box
      {...(onPress ? { onPress, accessibilityRole: 'button' as const, accessibilityLabel: `${game.homeTeamName} versus ${game.awayTeamName}, ${game.status === 'final' ? 'see the result' : 'where to watch'}` } : {})}
      style={[styles.card, live && styles.liveCard, width ? { width } : null]}
    >
      <View style={styles.top}>
        {live ? (
          <Text style={styles.live}>● LIVE{clock ? ` · ${clock}` : ''}</Text>
        ) : (
          <View style={styles.whenRow}>
            <Text style={styles.when}>{game.status === 'final' ? 'Full time' : game.status === 'postponed' ? 'Postponed' : kickoffLabel(game.startsAt)}</Text>
            {reminded ? <Ionicons name="notifications" size={isTV ? 18 : 12} color={colors.accent} accessibilityLabel="Reminder set" /> : null}
          </View>
        )}
        {game.leagueName ? <Text style={styles.league} numberOfLines={1}>{game.leagueName}</Text> : null}
      </View>
      <View style={styles.teams}>
        <View style={styles.team}>
          <TeamBadge url={game.homeBadge} name={game.homeTeamName} />
          <Text style={styles.teamName} numberOfLines={1}>{game.homeTeamName}</Text>
        </View>
        <Text style={styles.score}>{score ?? 'v'}</Text>
        <View style={styles.team}>
          <TeamBadge url={game.awayBadge} name={game.awayTeamName} />
          <Text style={styles.teamName} numberOfLines={1}>{game.awayTeamName}</Text>
        </View>
      </View>
      {footer ? <Text style={styles.cta} numberOfLines={1}>{footer}</Text> : onPress ? <Text style={styles.cta}>{live ? 'Tap to watch' : game.status === 'final' ? 'Share the result' : 'Where to watch'}</Text> : null}
    </Box>
  );
}

const styles = themed(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: spacing.md, gap: spacing.sm },
  liveCard: { borderWidth: 1.5, borderColor: '#FF5A5A' },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  live: { color: '#FF5A5A', fontWeight: '900', fontSize: isTV ? 18 : 12, letterSpacing: 1 },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  when: { color: colors.accent, fontWeight: '800', fontSize: isTV ? 18 : 12 },
  league: { color: colors.textMuted, fontSize: isTV ? 16 : 11, flexShrink: 1 },
  teams: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  team: { flex: 1, alignItems: 'center', gap: 4 },
  teamName: { color: colors.text, fontWeight: '700', fontSize: isTV ? 20 : 13, textAlign: 'center' },
  score: { color: colors.text, fontWeight: '900', fontSize: isTV ? 32 : 20, minWidth: 54, textAlign: 'center' },
  cta: { color: colors.accent, fontWeight: '800', fontSize: isTV ? 16 : 12, textAlign: 'center' },
  fallback: { backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  fallbackText: { color: colors.text, fontWeight: '800' },
}));
