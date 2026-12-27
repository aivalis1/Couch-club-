import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { GameCard, TeamBadge, openGame } from '@/components/GameCard';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useFollowActions, useFollows, useSchedule, type Team } from '@/lib/sportsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;

/** A team's page: follow it, and see what's on now, what's coming up and recent results. */
export default function TeamPage() {
  const p = useLocalSearchParams<{ id: string; name?: string; badge?: string; league?: string; sport?: string; short?: string }>();
  const team: Team = { externalId: String(p.id), name: p.name || 'Team', badgeUrl: p.badge || undefined, leagueName: p.league || undefined, sport: p.sport || undefined, shortName: p.short || undefined };
  const follows = useFollows();
  const actions = useFollowActions();
  const schedule = useSchedule(team.externalId);
  const following = (follows.data ?? []).some((t) => t.externalId === team.externalId);
  const s = schedule.data;

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={team.name} subtitle={[team.leagueName, team.sport].filter(Boolean).join(' · ')} />
      <ScrollView contentContainerStyle={styles.body}>
        <FocusRow style={styles.head}>
          <TeamBadge url={team.badgeUrl} name={team.name} size={isTV ? 120 : 72} />
          <FocusButton
            label={following ? 'Following ✓' : 'Follow'}
            variant={following ? 'secondary' : 'primary'}
            busy={actions.follow.isPending || actions.unfollow.isPending}
            onPress={() => (following ? actions.unfollow.mutate(team) : actions.follow.mutate(team))}
          />
        </FocusRow>
        <FocusButton
          label={`Post about ${team.name}`}
          variant="secondary"
          size="small"
          onPress={() => router.push({ pathname: '/share-sports', params: { team: JSON.stringify(team) } })}
        />
        {schedule.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
        {schedule.error ? <Notice text={errorText(schedule.error, 'Could not load the schedule.')} tone="error" /> : null}

        {s?.live.length ? <Text style={styles.label}>ON NOW</Text> : null}
        {s?.live.map((g) => <GameCard key={g.externalId} game={g} live onPress={() => openGame(g)} />)}

        <Text style={styles.label}>COMING UP</Text>
        {s?.next.map((g) => <GameCard key={g.externalId} game={g} onPress={() => openGame(g)} />)}
        {s && !s.next.length ? <Text style={styles.muted}>No games scheduled yet. The schedule fills in as the league publishes it.</Text> : null}

        {s?.past.length ? <Text style={styles.label}>RECENT RESULTS</Text> : null}
        {s?.past.map((g) => <GameCard key={g.externalId} game={g} footer="Share the result" onPress={() => openGame(g)} />)}
        <Text style={styles.credit}>Sports data from TheSportsDB.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, paddingBottom: spacing.xl },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.md },
  muted: { color: colors.textMuted, fontSize: 14 },
  credit: { color: colors.textMuted, fontSize: 11, marginTop: spacing.lg },
}));
