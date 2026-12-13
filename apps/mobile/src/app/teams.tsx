import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { TeamBadge } from '@/components/GameCard';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { openTeam } from '@/lib/openTeam';
import { useFollowActions, useFollows, useLeagues, useLeagueTeams, useTeamSearch, type Team } from '@/lib/sportsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen, realTV } from '@/lib/layout';

const isTV = bigScreen;

/**
 * Pick your teams: from any league. Browse a league's teams, or search for
 * any team at all ("Olympiacos"). Tap the circle to follow, the name to open.
 */
export default function TeamPicker() {
  const [query, setQuery] = useState('');
  const follows = useFollows();
  const leagues = useLeagues();
  const [league, setLeague] = useState<string | undefined>();
  const leagueTeams = useLeagueTeams(query.trim().length >= 2 ? undefined : (league ?? leagues.data?.[0]?.id));
  const search = useTeamSearch(query);
  const actions = useFollowActions();
  const [error, setError] = useState<string | null>(null);

  const mine = follows.data ?? [];
  const isMine = (t: Team) => mine.some((m) => m.externalId === t.externalId);
  const toggle = (t: Team) => {
    setError(null);
    const report = { onError: (err: unknown) => setError(errorText(err)) };
    if (isMine(t)) actions.unfollow.mutate(t, report);
    else actions.follow.mutate(t, report);
  };
  const searching = query.trim().length >= 2;
  const list = searching ? (search.data ?? []) : (leagueTeams.data ?? []);
  const activeLeague = league ?? leagues.data?.[0]?.id;

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Your teams" subtitle={`${mine.length} ${mine.length === 1 ? 'team' : 'teams'} followed`} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <TextField value={query} onChangeText={setQuery} placeholder="Search any team, e.g. Olympiacos" autoCorrect={false} returnKeyType="search" />
        {error ? <Notice text={error} tone="error" /> : null}

        {!searching && mine.length ? (
          <>
            <Text style={styles.label}>FOLLOWING</Text>
            {mine.map((t) => (
              <TeamRow key={t.externalId} team={t} on onToggle={() => toggle(t)} />
            ))}
          </>
        ) : null}

        {!searching ? (
          <>
            <Text style={styles.label}>BROWSE A LEAGUE</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {(leagues.data ?? []).map((l) => (
                <Chip key={l.id} label={l.name} on={activeLeague === l.id} onPress={() => setLeague(l.id)} />
              ))}
            </ScrollView>
          </>
        ) : (
          <Text style={styles.label}>RESULTS</Text>
        )}
        {(searching ? search.isFetching : leagueTeams.isFetching || leagues.isLoading) ? <ActivityIndicator color={colors.accent} /> : null}
        {(search.error || leagueTeams.error) ? <Notice text={errorText(search.error ?? leagueTeams.error, 'Sports data is unavailable right now.')} tone="error" /> : null}
        {list.map((t) => (
          <TeamRow key={t.externalId} team={t} on={isMine(t)} onToggle={() => toggle(t)} />
        ))}
        {searching && search.isSuccess && !list.length ? <Text style={styles.muted}>No team by that name. Try the club's usual name, like "Real Madrid".</Text> : null}
        <Text style={styles.credit}>Sports data from TheSportsDB.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function TeamRow({ team, on, onToggle }: { team: Team; on: boolean; onToggle: () => void }) {
  return (
    <View style={[styles.row, on && styles.rowOn]}>
      <Pressable accessibilityRole="button" onPress={() => openTeam(team)} style={styles.rowMain}>
        <TeamBadge url={team.badgeUrl} name={team.name} size={36} />
        <View style={styles.grow}>
          <Text style={styles.name}>{team.name}</Text>
          {team.leagueName ? <Text style={styles.muted}>{[team.leagueName, team.sport].filter(Boolean).join(' · ')}</Text> : null}
        </View>
      </Pressable>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Follow ${team.name}`} onPress={onToggle} hitSlop={8} style={[styles.check, on && styles.checkOn]}>
        <Text style={[styles.checkText, on && styles.checkTextOn]}>{on ? '✓' : '+'}</Text>
      </Pressable>
    </View>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, paddingBottom: spacing.xl },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.md },
  muted: { color: colors.textMuted, fontSize: 13 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 22, padding: spacing.sm, paddingRight: spacing.md, borderWidth: 1.5, borderColor: 'transparent' },
  rowOn: { borderColor: colors.accent },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  check: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkText: { color: colors.text, fontWeight: '900', fontSize: 16 },
  checkTextOn: { color: colors.onAccent },
  credit: { color: colors.textMuted, fontSize: 11, marginTop: spacing.lg },
}));
