import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { GameCard } from '@/components/GameCard';
import { PlaceBet } from '@/components/PlaceBet';
import { RemindMe } from '@/components/RemindMe';
import { ScreenHeader } from '@/components/ScreenHeader';
import { bigScreen } from '@/lib/layout';
import { useLatestGame } from '@/lib/gameScores';
import { openFirst } from '@/lib/openWatch';
import { useProfile } from '@/lib/profileApi';
import type { Fixture } from '@/lib/sportsApi';
import type { LiveGame } from '@/lib/liveSports';
import { gameSearchUrl, gameServiceOptions, serviceUrls } from '@/lib/sportsWatch';
import { colors, spacing, themed } from '@/lib/theme';

const isTV = bigScreen;

/** One game, and where to watch it: your services that carry the league first, then the others. Before it starts, Remind me; before it ends, Place a bet. Once it's over, Share the result. */
export default function GameScreen() {
  const { g } = useLocalSearchParams<{ g?: string }>();
  const profile = useProfile();
  let game: (Fixture & Partial<Pick<LiveGame, 'broadcasts' | 'clock'>>) | undefined;
  try {
    game = g ? (JSON.parse(g) as Fixture) : undefined;
  } catch {
    game = undefined;
  }
  // Opened from a post or a list, the score may have moved on since; it keeps up while the page is open.
  game = useLatestGame(game);
  if (!game) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenHeader title="Game" />
        <FocusButton label="Back" onPress={() => router.back()} style={styles.pad} />
      </SafeAreaView>
    );
  }

  const live = game.status === 'live';
  const finished = game.status === 'final';
  const options = gameServiceOptions(game, profile.data?.myServices ?? []);
  const channels = game.broadcasts ?? [];
  const mine = options.filter((o) => o.mine);
  const others = options.filter((o) => !o.mine);
  const open = (urls: string[]) => void openFirst(urls);
  const watchButton = (o: (typeof options)[number], primary: boolean) => (
    <FocusButton
      key={o.service.id}
      label={`${live ? 'Watch' : 'Open'} on ${o.service.name}`}
      variant={primary ? 'primary' : 'secondary'}
      onPress={() => open(serviceUrls(o.service, game!.homeTeamName))}
    />
  );

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={`${game.homeTeamName} v ${game.awayTeamName}`} subtitle={game.leagueName} />
      <ScrollView contentContainerStyle={styles.body}>
        <GameCard game={game} live={live} clock={game.clock} />
        <FocusButton
          label={finished ? 'Share the result' : live ? "I'm watching: tell friends" : 'Share this game'}
          variant={finished ? 'primary' : 'secondary'}
          onPress={() => router.push({ pathname: '/share-sports', params: { g: JSON.stringify(game) } })}
        />
        {finished ? (
          <>
            <Text style={styles.help}>Post the final score to the sports feed, with what you thought of it. Send it on to friends or a group from the post.</Text>
            {isTV ? null : (
              <FocusButton
                label="Watch the highlights"
                variant="ghost"
                onPress={() => open([`https://www.youtube.com/results?search_query=${encodeURIComponent(`${game!.homeTeamName} vs ${game!.awayTeamName} highlights`)}`])}
              />
            )}
          </>
        ) : null}
        <RemindMe game={game} />
        <PlaceBet game={game} />
        {finished ? null : (
          <>
            {channels.length ? <Text style={styles.help}>On TV in the US: {channels.join(', ')}</Text> : null}

            {mine.length ? (
              <>
                <Text style={styles.label}>ON YOUR SERVICES</Text>
                {mine.map((o) => watchButton(o, true))}
              </>
            ) : null}

            {others.length ? (
              <>
                <Text style={styles.label}>{mine.length ? (channels.length ? 'ALSO HAS IT' : 'ALSO SHOWS GAMES') : channels.length ? 'WHERE IT’S ON' : `WHERE ${game.leagueName?.toUpperCase() ?? 'IT'} STREAMS`}</Text>
                {others.map((o) => watchButton(o, !mine.length && o === others[0]))}
              </>
            ) : null}

            <Text style={styles.help}>
              {channels.length
                ? 'Not on your apps, or watching outside the US? Look up who has this game:'
                : options.length > 1
                ? `Each ${game.leagueName ?? 'league'} game airs on one of these, and it changes week to week. Not sure which? Look it up:`
                : options.length
                ? 'Not showing there? Look up who has this game:'
                : 'Find out which channel or app has this game:'}
            </Text>
            <FocusButton label="Find where this game is on" variant="ghost" onPress={() => open([gameSearchUrl(game!.homeTeamName, game!.awayTeamName)])} />
            {options.length ? (
              <FocusButton label="Set which services you have" size="small" variant="ghost" onPress={() => router.push('/services')} />
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  pad: { margin: spacing.md },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, maxWidth: 720, width: '100%', alignSelf: 'center' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.md },
  help: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: spacing.md },
}));
