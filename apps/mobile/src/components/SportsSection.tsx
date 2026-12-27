import { router } from 'expo-router';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';

import { openTeam } from '@/lib/openTeam';
import { useFollows, useMyGames } from '@/lib/sportsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { GameCard, TeamBadge, openGame } from './GameCard';
import { bigScreen, realTV } from '@/lib/layout';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;
const pad = isTV ? spacing.xl : spacing.md;

/** Sports on the Watch tab: your teams' games on now, your teams, and what's coming up. */
export function SportsSection({ showUpcoming }: { showUpcoming: boolean }) {
  const follows = useFollows();
  const games = useMyGames();
  const teams = follows.data ?? [];
  if (follows.isPending && follows.fetchStatus === 'idle') return null;

  if (follows.isSuccess && !teams.length) {
    return (
      <Pressable accessibilityRole="button" onPress={() => router.push('/teams')} style={styles.prompt}>
        <Text style={styles.promptTitle}>Follow your teams</Text>
        <Text style={styles.muted}>See their games here when they are on, from any league.</Text>
      </Pressable>
    );
  }

  const live = games.data?.live ?? [];
  const next = games.data?.next ?? [];
  return (
    <View style={styles.section}>
      {live.length ? (
        <>
          <Text style={styles.title}>Live now</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
            {live.map((g) => (
              <GameCard key={g.externalId} game={g} live width={isTV ? 420 : 260} onPress={() => openGame(g)} />
            ))}
          </ScrollView>
        </>
      ) : null}
      <FocusRow style={styles.headRow}>
        <Text style={styles.title}>Your teams</Text>
        <Pressable onPress={() => router.push('/teams')} hitSlop={8}>
          <Text style={styles.link}>Add more teams</Text>
        </Pressable>
      </FocusRow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
        {teams.map((t) => (
          <Pressable key={t.externalId} accessibilityRole="button" onPress={() => openTeam(t)} style={styles.team}>
            <TeamBadge url={t.badgeUrl} name={t.name} size={isTV ? 64 : 40} />
            <Text style={styles.teamName} numberOfLines={1}>{t.shortName || t.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {showUpcoming ? (
        <>
          <Text style={styles.title}>Coming up</Text>
          {games.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
          <View style={styles.vList}>
            {next.slice(0, 6).map((g) => (
              <GameCard key={g.externalId} game={g} onPress={() => openGame(g)} />
            ))}
          </View>
          {games.isSuccess && !next.length ? <Text style={[styles.muted, styles.padded]}>No games in the next two weeks.</Text> : null}
        </>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  section: { marginTop: spacing.lg },
  title: { color: colors.text, fontSize: isTV ? 30 : 19, fontWeight: '800', paddingHorizontal: pad, marginBottom: spacing.sm, marginTop: spacing.sm },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingRight: pad },
  link: { color: colors.accent, fontWeight: '700' },
  hList: { paddingHorizontal: pad, gap: spacing.sm },
  vList: { paddingHorizontal: pad, gap: spacing.sm },
  team: { alignItems: 'center', width: isTV ? 120 : 72, gap: 4 },
  teamName: { color: colors.textMuted, fontSize: isTV ? 16 : 11, fontWeight: '600' },
  prompt: { marginHorizontal: pad, marginTop: spacing.lg, padding: spacing.md, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border },
  promptTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13 },
  padded: { paddingHorizontal: pad },
}));
