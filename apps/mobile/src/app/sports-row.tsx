import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip } from '@/components/Chip';
import { ConfirmButton } from '@/components/ConfirmButton';
import { FocusButton } from '@/components/FocusButton';
import { Notice, errorText } from '@/components/Notice';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { bigScreen } from '@/lib/layout';
import { LIVE_LEAGUES, LIVE_SPORTS, SPORT_LABELS, emptyRules, type LiveSportsRules, type RowTeam } from '@/lib/liveSports';
import { useFollows, useTeamSearch, type Team } from '@/lib/sportsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { useRowActions, useWatchRows } from '@/lib/watchApi';
import { FocusRow } from '@/components/FocusRow';

const isTV = bigScreen;

const toRowTeam = (t: Team): RowTeam => ({
  id: t.externalId,
  name: t.name,
  shortName: t.shortName,
  badgeUrl: t.badgeUrl,
  leagueName: t.leagueName,
  sport: t.sport,
});

/** Adds a pick to the end of the list, or takes it off: the order picked is the order they come first in. */
const toggleIn = <T,>(list: T[], item: T, same: (a: T, b: T) => boolean = (a, b) => a === b) =>
  list.some((x) => same(x, item)) ? list.filter((x) => !same(x, item)) : [...list, item];

/**
 * Make or change a live sports row: a row of games on right now. First pick
 * what matters to you (sports, leagues, teams); those games go first, on the
 * apps you have.
 */
export default function SportsRowSetup() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const watch = useWatchRows();
  const existing = id ? watch.rows.find((r) => r.id === id && r.live) : undefined;
  const follows = useFollows();
  const actions = useRowActions();

  const [name, setName] = useState('Live sports');
  const [rules, setRules] = useState<LiveSportsRules>(emptyRules);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const search = useTeamSearch(query);
  const [error, setError] = useState<string | null>(null);

  // Fill the form: from the row being changed, or for a new row with the teams you follow ticked.
  useEffect(() => {
    if (loaded) return;
    if (id) {
      if (!existing) return;
      setName(existing.name);
      setRules(existing.live!);
      setLoaded(true);
    } else if (!follows.isPending || follows.fetchStatus === 'idle') {
      setRules((r) => ({ ...r, teams: (follows.data ?? []).map(toRowTeam) }));
      setLoaded(true);
    }
  }, [id, existing, follows.isPending, follows.fetchStatus, follows.data, loaded]);

  const sameTeam = (a: RowTeam, b: RowTeam) => a.id === b.id;
  const toggleTeam = (t: RowTeam) => setRules((r) => ({ ...r, teams: toggleIn(r.teams, t, sameTeam) }));
  const toggleLeague = (lid: string) => setRules((r) => ({ ...r, leagues: toggleIn(r.leagues, lid) }));
  const toggleSport = (s: string) => setRules((r) => ({ ...r, sports: toggleIn(r.sports, s) }));

  // Teams to tick: the ones on the row, then the ones you follow, then search results.
  const followed = (follows.data ?? []).map(toRowTeam);
  const searching = query.trim().length >= 2;
  const found = searching ? (search.data ?? []).map(toRowTeam) : [];
  const teamChoices = [...rules.teams, ...followed, ...found].filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i);
  // Leagues of the sports you picked come first.
  const leagues = [...LIVE_LEAGUES].sort((a, b) => Number(rules.sports.includes(b.sport)) - Number(rules.sports.includes(a.sport)));
  const picks = rules.teams.length + rules.leagues.length + rules.sports.length;

  const saving = actions.saveLiveRow.isPending;
  const save = () => {
    setError(null);
    actions.saveLiveRow.mutate(
      { row: existing, name, rules },
      { onSuccess: () => router.back(), onError: (err) => setError(errorText(err, 'Could not save the row.')) },
    );
  };

  if (!loaded) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenHeader title={id ? 'Edit row' : 'Live sports row'} />
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader title={existing ? `Edit ${existing.name}` : 'Live sports row'} subtitle="Games on right now, your picks first" />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.help}>
            Pick what you care about. Games with your teams go first, then your leagues in the order you tick them, then your sports. Each game says which app has it, and the row can show only games on your apps.
          </Text>

          <Text style={styles.label}>Row name</Text>
          <TextField value={name} onChangeText={setName} placeholder="Live sports" maxLength={40} returnKeyType="done" />

          <Text style={styles.label}>Sports</Text>
          <FocusRow style={styles.chips}>
            {LIVE_SPORTS.map((s) => (
              <Chip key={s} label={SPORT_LABELS[s]} on={rules.sports.includes(s)} onPress={() => toggleSport(s)} />
            ))}
          </FocusRow>

          <Text style={styles.label}>Leagues{rules.leagues.length ? ` · ${rules.leagues.length} picked` : ''}</Text>
          <FocusRow style={styles.chips}>
            {leagues.map((l) => {
              const at = rules.leagues.indexOf(l.id);
              return <Chip key={l.id} label={at >= 0 ? `${at + 1}. ${l.name}` : l.name} on={at >= 0} onPress={() => toggleLeague(l.id)} />;
            })}
          </FocusRow>

          <Text style={styles.label}>Teams{rules.teams.length ? ` · ${rules.teams.length} picked` : ''}</Text>
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder="Find a team, like Olympiacos"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {searching && search.isFetching ? <ActivityIndicator color={colors.accent} /> : null}
          {teamChoices.length ? (
            <FocusRow style={styles.chips}>
              {teamChoices.map((t) => (
                <Chip key={t.id} label={t.shortName || t.name} on={rules.teams.some((x) => x.id === t.id)} onPress={() => toggleTeam(t)} />
              ))}
            </FocusRow>
          ) : (
            <Text style={styles.help}>{searching ? 'No teams by that name.' : 'Search for a team to put its games first.'}</Text>
          )}

          <Text style={styles.label}>After your picks</Text>
          <FocusRow style={styles.chips}>
            <Chip label="Show other live games too" on={!rules.onlyPicks} onPress={() => setRules((r) => ({ ...r, onlyPicks: false }))} />
            <Chip label="Only my picks" on={rules.onlyPicks} onPress={() => setRules((r) => ({ ...r, onlyPicks: true }))} />
          </FocusRow>
          {rules.onlyPicks && !picks ? <Text style={styles.help}>Pick at least one sport, league or team, or the row will show every game.</Text> : null}

          {error ? <Notice text={error} tone="error" /> : null}
          <FocusButton label={existing ? 'Save changes' : 'Make my row'} variant="primary" busy={saving} onPress={save} style={styles.save} />
          {existing ? (
            <ConfirmButton
              label="Delete this row"
              confirmLabel="Tap again to delete"
              onConfirm={() =>
                actions.deleteRow.mutate({ row: existing }, { onSuccess: () => router.back(), onError: (err) => setError(errorText(err)) })
              }
            />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.sm, maxWidth: 900 },
  label: { color: colors.textMuted, fontSize: isTV ? 22 : 14, fontWeight: '700', marginTop: spacing.md },
  help: { color: colors.textMuted, fontSize: isTV ? 22 : 14, lineHeight: isTV ? 30 : 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  save: { marginTop: spacing.lg },
}));
