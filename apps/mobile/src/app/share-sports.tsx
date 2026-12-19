import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { ScrollView } from '@/components/TvScroll';
import { Pressable } from '@/components/TvPressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FocusButton } from '@/components/FocusButton';
import { GameCard, TeamBadge } from '@/components/GameCard';
import { Notice, errorText } from '@/components/Notice';
import { SportsMedia } from '@/components/PostCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useFriends, useGroups, useShareSports, type PostGame } from '@/lib/friendsApi';
import { emptyRules, leaguesToFetch, rankGames } from '@/lib/liveSports';
import { useProfile } from '@/lib/profileApi';
import { useFollows, useLiveGames, useMyGames, useTeamSearch, type Team } from '@/lib/sportsApi';
import { colors, spacing, themed } from '@/lib/theme';
import { bigScreen } from '@/lib/layout';

const isTV = bigScreen;

function parse<T>(raw: string | undefined): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

/**
 * Share a game or a team: post it on the sports feed, send it to friends (in
 * Messages) and groups (in their chat), or both. Only sports go on the sports
 * feed, so it's always about a game (one on now or today, or any game from its
 * page) or a team: pick one, say whether you're watching, add what you think.
 * Params: g (a game, as JSON) or team (a team, as JSON), to start with it
 * picked; to (a friend) or group (a group) to start as just a send to them.
 */
export default function ShareSportsScreen() {
  const p = useLocalSearchParams<{ g?: string; team?: string; to?: string; group?: string }>();
  const [game, setGame] = useState<PostGame | undefined>(() => parse<PostGame>(p.g));
  const [team, setTeam] = useState<Team | undefined>(() => parse<Team>(p.team));
  const [watching, setWatching] = useState(() => {
    const g = parse<PostGame>(p.g);
    return !g || g.status === 'live' || g.status === 'scheduled';
  });
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  // Posting is optional: opened from a friend or a group, it starts as just a send.
  const [postIt, setPostIt] = useState(!p.to && !p.group);
  const [friendIds, setFriendIds] = useState<string[]>(p.to ? [p.to] : []);
  const [groupIds, setGroupIds] = useState<string[]>(p.group ? [p.group] : []);
  const [friendFilter, setFriendFilter] = useState('');
  const [showAllFriends, setShowAllFriends] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const share = useShareSports();
  const friends = useFriends();
  const groups = useGroups();

  const toggleFriend = (id: string) => setFriendIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const toggleGroup = (id: string) => setGroupIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const allFriends = friends.data?.friends ?? [];
  const matching = allFriends.filter((f) => !friendFilter.trim() || f.name.toLowerCase().includes(friendFilter.trim().toLowerCase()));
  // Keep the list short: picked friends always show, then the first few unless "Show all" or a search.
  const shownFriends = showAllFriends || friendFilter.trim() ? matching : matching.filter((f, i) => i < 5 || friendIds.includes(f.id));
  const sending = friendIds.length + groupIds.length;
  const pickedNames = [
    ...allFriends.filter((f) => friendIds.includes(f.id)).map((f) => f.name.split(/\s+/)[0]),
    ...(groups.data ?? []).filter((g) => groupIds.includes(g.id)).map((g) => g.name),
  ];
  const sendTo = sending === 1 && pickedNames[0] ? pickedNames[0] : `${sending} ${friendIds.length && groupIds.length ? 'chats' : friendIds.length ? 'friends' : 'groups'}`;
  const shareLabel = postIt && sending ? `Post and send to ${sendTo}` : postIt ? 'Post to the sports feed' : sending ? `Send to ${sendTo}` : 'Pick who to send it to';

  const picked = !!game || !!team;
  const pickGame = (g: PostGame) => {
    setGame(g);
    setTeam(undefined);
    setWatching(g.status === 'live' || g.status === 'scheduled');
  };
  const pickTeam = (t: Team) => {
    setTeam(t);
    setGame(undefined);
  };
  const clear = () => {
    setGame(undefined);
    setTeam(undefined);
  };

  if (!picked) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScreenHeader title="Share a game" subtitle="Post it, or send it to friends and groups" />
        <Picker onGame={pickGame} onTeam={pickTeam} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScreenHeader title={game ? 'Share a game' : 'Share a team'} subtitle={game ? `${game.homeTeamName} v ${game.awayTeamName}` : team?.name} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <SportsMedia game={game} team={team} compact />
          <Pressable onPress={clear} hitSlop={8}>
            <Text style={styles.link}>{game ? 'Pick another game' : 'Pick a game or another team'}</Text>
          </Pressable>

          {game ? (
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: watching }} onPress={() => setWatching(!watching)} style={[styles.choice, watching && styles.on]}>
              <Ionicons name="tv-outline" size={22} color={watching ? colors.accent : colors.textMuted} />
              <View style={styles.grow}>
                <Text style={styles.choiceLabel}>I&apos;m watching this game</Text>
                <Text style={styles.muted}>{watching ? 'Friends see you are on it, and can join in' : 'Off: just talking about it'}</Text>
              </View>
              <View style={[styles.toggle, watching && styles.toggleOn]}>
                <View style={[styles.knob, watching && styles.knobOn]} />
              </View>
            </Pressable>
          ) : null}

          <Text style={styles.label}>On the sports feed</Text>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: postIt }} onPress={() => setPostIt(!postIt)} style={[styles.choice, postIt && styles.on]}>
            <Ionicons name="megaphone-outline" size={22} color={postIt ? colors.accent : colors.textMuted} />
            <View style={styles.grow}>
              <Text style={styles.choiceLabel}>Post it on my feed</Text>
              <Text style={styles.muted}>{postIt ? 'Your friends see it in the sports feed' : 'Off: just send it to the friends and groups you pick below'}</Text>
            </View>
            <View style={[styles.toggle, postIt && styles.toggleOn]}>
              <View style={[styles.knob, postIt && styles.knobOn]} />
            </View>
          </Pressable>
          {postIt ? (
            <View style={styles.audience}>
              <Audience icon="people" label="Friends only" help="Only your friends" on={!isPublic} onPress={() => setIsPublic(false)} />
              <Audience icon="globe-outline" label="Public" help="Everyone on Couch Club" on={isPublic} onPress={() => setIsPublic(true)} />
            </View>
          ) : null}

          <TextField value={headline} onChangeText={setHeadline} placeholder="Title (optional)" maxLength={80} />
          <TextField
            value={body}
            onChangeText={setBody}
            placeholder={game ? 'What do you think? Who wins? (optional)' : 'Say something about them (optional)'}
            maxLength={1000}
            multiline
            style={styles.multiline}
          />

          <Text style={styles.label}>Send to friends</Text>
          {friends.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
          {allFriends.length > 6 ? <TextField value={friendFilter} onChangeText={setFriendFilter} placeholder="Search your friends" autoCorrect={false} /> : null}
          {shownFriends.map((f) => (
            <Tick key={f.id} label={f.name} on={friendIds.includes(f.id)} onPress={() => toggleFriend(f.id)} />
          ))}
          {!showAllFriends && !friendFilter.trim() && shownFriends.length < matching.length ? (
            <Pressable onPress={() => setShowAllFriends(true)} hitSlop={8}>
              <Text style={styles.link}>Show all {allFriends.length} friends</Text>
            </Pressable>
          ) : null}
          {friends.isSuccess && !allFriends.length ? <Text style={styles.muted}>No friends yet. Find people on the Friends tab.</Text> : null}

          <Text style={styles.label}>Send to a group</Text>
          {groups.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
          {(groups.data ?? []).map((g) => (
            <Tick key={g.id} label={g.name} on={groupIds.includes(g.id)} onPress={() => toggleGroup(g.id)} />
          ))}
          {groups.isSuccess && !groups.data.length ? <Text style={styles.muted}>No groups yet. Make one on the Friends tab.</Text> : null}

          {error ? <Notice text={error} tone="error" /> : null}
          <FocusButton
            label={shareLabel}
            variant="primary"
            disabled={!postIt && !sending}
            busy={share.isPending}
            onPress={() => {
              setError(null);
              share.mutate(
                { game, team, watching, headline, body, isPublic, post: postIt, friendIds, groupIds },
                { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/')), onError: (err) => setError(errorText(err, 'Could not share that.')) },
              );
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Games on now and today (your teams first), your teams' next games, and any team. */
function Picker({ onGame, onTeam }: { onGame: (g: PostGame) => void; onTeam: (t: Team) => void }) {
  const follows = useFollows();
  const profile = useProfile();
  const mine = useMyGames();
  const [query, setQuery] = useState('');
  const search = useTeamSearch(query);
  const rules = { ...emptyRules(), teams: (follows.data ?? []).map((t) => ({ id: t.externalId, name: t.name, sport: t.sport })) };
  const live = useLiveGames(leaguesToFetch(rules));
  const ranked = live.data ? rankGames(live.data, rules, profile.data?.myServices ?? [], false) : [];
  const onNow = ranked.filter((r) => r.game.status === 'live');
  const soon = ranked.filter((r) => r.game.status !== 'live').slice(0, 12);
  const seen = new Set(ranked.map((r) => r.game.externalId));
  const teamGames = [...(mine.data?.live ?? []), ...(mine.data?.next ?? [])].filter((g) => !seen.has(g.externalId)).slice(0, 6);
  const searching = query.trim().length >= 2;

  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <TextField value={query} onChangeText={setQuery} placeholder="Search for a team" autoCorrect={false} returnKeyType="search" />
      {searching ? (
        <>
          {search.isFetching ? <ActivityIndicator color={colors.accent} /> : null}
          {(search.data ?? []).slice(0, 15).map((t) => (
            <TeamRow key={t.externalId} team={t} onPress={() => onTeam(t)} />
          ))}
          {search.isSuccess && !search.data.length ? <Text style={styles.muted}>No teams found.</Text> : null}
        </>
      ) : (
        <>
          {live.isLoading ? <ActivityIndicator color={colors.accent} /> : null}
          {live.error ? <Notice text={errorText(live.error, "Couldn't load today's games.")} tone="error" /> : null}
          {onNow.length ? <Text style={styles.label}>ON NOW</Text> : null}
          {onNow.map((r) => (
            <GameCard key={r.game.externalId} game={r.game} live clock={r.game.clock} footer="Share this game" onPress={() => onGame(r.game)} />
          ))}
          {teamGames.length ? <Text style={styles.label}>YOUR TEAMS</Text> : null}
          {teamGames.map((g) => (
            <GameCard key={g.externalId} game={g} live={g.status === 'live'} footer="Share this game" onPress={() => onGame(g)} />
          ))}
          {soon.length ? <Text style={styles.label}>TODAY AND TOMORROW</Text> : null}
          {soon.map((r) => (
            <GameCard key={r.game.externalId} game={r.game} footer="Share this game" onPress={() => onGame(r.game)} />
          ))}
          {live.isSuccess && !ranked.length && !teamGames.length ? <Text style={styles.muted}>No games on today. Search for a team to post about them.</Text> : null}
          {follows.data?.length ? (
            <>
              <Text style={styles.label}>OR POST ABOUT A TEAM</Text>
              {follows.data.map((t) => (
                <TeamRow key={t.externalId} team={t} onPress={() => onTeam(t)} />
              ))}
            </>
          ) : null}
          <Text style={styles.muted}>Looking for an older game? Open the team&apos;s page, tap the game, then Share this game.</Text>
        </>
      )}
    </ScrollView>
  );
}

function TeamRow({ team, onPress }: { team: Team; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Share ${team.name}`} onPress={onPress} style={styles.teamRow}>
      <TeamBadge url={team.badgeUrl} name={team.name} size={isTV ? 48 : 34} />
      <View style={styles.grow}>
        <Text style={styles.choiceLabel} numberOfLines={1}>
          {team.name}
        </Text>
        {team.leagueName ? <Text style={styles.muted}>{team.leagueName}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

function Tick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={[styles.tick, on && styles.on]}>
      <View style={[styles.box, on && styles.radioOn]}>{on ? <Ionicons name="checkmark" size={16} color={colors.onAccent} /> : null}</View>
      <Text style={styles.choiceLabel}>{label}</Text>
    </Pressable>
  );
}

function Audience({ icon, label, help, on, onPress }: { icon: 'people' | 'globe-outline'; label: string; help: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.choice, on && styles.on]}>
      <Ionicons name={icon} size={22} color={on ? colors.accent : colors.textMuted} />
      <View style={styles.grow}>
        <Text style={styles.choiceLabel}>{label}</Text>
        <Text style={styles.muted}>{help}</Text>
      </View>
      <View style={[styles.radio, on && styles.radioOn]}>{on ? <Ionicons name="checkmark" size={14} color={colors.onAccent} /> : null}</View>
    </Pressable>
  );
}

const styles = themed(() => ({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { padding: isTV ? spacing.xl : spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2, maxWidth: 720, width: '100%', alignSelf: 'center' },
  grow: { flex: 1 },
  link: { color: colors.accent, fontWeight: '700' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '800', marginTop: spacing.md, letterSpacing: 1 },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  audience: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: { flex: 1, minWidth: 220, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: 20, padding: spacing.md, borderWidth: 1.5, borderColor: 'transparent' },
  on: { borderColor: colors.accent },
  choiceLabel: { color: colors.text, fontSize: 16, fontWeight: '700' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  tick: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: 18, padding: spacing.sm + 2, borderWidth: 1.5, borderColor: 'transparent' },
  box: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggle: { width: 46, height: 28, borderRadius: 14, backgroundColor: colors.border, padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.accent },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: 18, padding: spacing.sm + 2 },
}));
