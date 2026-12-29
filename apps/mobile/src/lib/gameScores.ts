// Keeps the score on a posted game up to date. A post keeps a copy of the game
// from when it was posted; this looks up where the game stands now.
import { useQuery } from '@tanstack/react-query';

import type { PostGame } from './friendsApi';
import { sports } from './sportsApi';
import { supabase } from './supabase';

export interface GameScore {
  id: string;
  status: PostGame['status'];
  homeScore?: number;
  awayScore?: number;
  clock?: string;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
/** No game lasts longer than this, so after it a score is looked up once, not again and again. */
const OVER_MS = 8 * HOUR;
/** With no answer from the server, a post that says LIVE is believed for this long after kick-off. */
const BELIEVE_LIVE_MS = 4 * HOUR;
/** The most games the server takes at once. */
const AT_ONCE = 40;

const hasScore = (g: Pick<PostGame, 'homeScore' | 'awayScore'>) => g.homeScore != null && g.awayScore != null;

/** Whether a post's own copy may be behind: anything but a final score. */
export function needsScore(g: PostGame): boolean {
  return Number.isFinite(Date.parse(g.startsAt)) && !(g.status === 'final' && hasScore(g));
}

/** How long until the score is worth checking again, or false when it won't change any more. */
export function nextCheck(g: PostGame, latest: GameScore | null | undefined, now = Date.now()): number | false {
  if (latest?.status === 'final' && hasScore(latest)) return false;
  const start = Date.parse(g.startsAt);
  // Before kick-off, wait for it (looking in once an hour keeps the timer short).
  if (now < start) return Math.min(Math.max(start - now, MINUTE), HOUR);
  return now - start < OVER_MS ? MINUTE : false;
}

/** The posted game with its latest score, clock and status. */
export function withScore(g: PostGame, latest: GameScore | null | undefined, now = Date.now()): PostGame {
  if (latest) {
    // A score that is missing from the answer doesn't wipe the one the post has, unless the game is off.
    const kept = hasScore(latest) ? latest : latest.status === 'live' || latest.status === 'final' ? g : undefined;
    return { ...g, status: latest.status, homeScore: kept?.homeScore, awayScore: kept?.awayScore, clock: latest.clock };
  }
  if (g.status === 'live' && now - Date.parse(g.startsAt) > BELIEVE_LIVE_MS) return { ...g, status: 'scheduled', homeScore: undefined, awayScore: undefined, clock: undefined };
  return g;
}

interface Waiting {
  game: PostGame;
  resolve: (s: GameScore | null) => void;
  reject: (err: unknown) => void;
}
let waiting: Waiting[] = [];

/** Every post on screen asks at about the same time, so they go to the server together. */
function fetchScore(game: PostGame): Promise<GameScore | null> {
  return new Promise((resolve, reject) => {
    waiting.push({ game, resolve, reject });
    if (waiting.length === 1) setTimeout(sendWaiting, 50);
  });
}

function sendWaiting() {
  const all = waiting;
  waiting = [];
  for (let i = 0; i < all.length; i += AT_ONCE) {
    const batch = all.slice(i, i + AT_ONCE);
    const games = batch.map(({ game: g }) => ({ id: g.externalId, leagueId: g.leagueId, home: g.homeTeamName, away: g.awayTeamName, startsAt: g.startsAt }));
    sports<{ scores: GameScore[] }>({ action: 'scores', games }).then(
      ({ scores }) => {
        const byId = new Map(scores.map((s) => [s.id, s]));
        for (const w of batch) w.resolve(byId.get(w.game.externalId) ?? null);
      },
      (err) => batch.forEach((w) => w.reject(err)),
    );
  }
}

/** A posted game as it stands now. Checked every minute from kick-off until it's over, then left alone. */
export function useLatestGame<T extends PostGame | undefined>(game: T): T {
  const { data } = useQuery({
    queryKey: ['game-score', game?.externalId],
    enabled: !!supabase && !!game?.externalId && needsScore(game),
    staleTime: (query) => (query.state.data?.status === 'final' && hasScore(query.state.data) ? Infinity : MINUTE / 2),
    retry: 1,
    refetchInterval: (query) => (game ? nextCheck(game, query.state.data) : false),
    queryFn: () => (Date.now() < Date.parse(game!.startsAt) ? null : fetchScore(game!)),
  });
  return (game ? withScore(game, needsScore(game) ? data : null) : game) as T;
}
