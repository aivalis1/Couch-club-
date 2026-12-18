import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from './auth';
import type { Fixture } from './sportsApi';
import { requireSupabase, supabase } from './supabase';

/**
 * Betting apps someone can link. Couch Club never signs in to them or sees
 * bets: "Place a bet" just opens the app. The links are the sportsbooks' own
 * web addresses, which iPhones hand straight to the app when it's installed
 * (and otherwise open the sportsbook's site, where you can get the app).
 */
export interface Sportsbook {
  id: string;
  name: string;
  url: string;
}

export const SPORTSBOOKS: Sportsbook[] = [
  { id: 'draftkings', name: 'DraftKings', url: 'https://sportsbook.draftkings.com/' },
  { id: 'fanduel', name: 'FanDuel', url: 'https://sportsbook.fanduel.com/' },
  { id: 'betmgm', name: 'BetMGM', url: 'https://sports.betmgm.com/' },
  { id: 'caesars', name: 'Caesars', url: 'https://www.caesars.com/sportsbook-and-casino' },
  { id: 'fanatics', name: 'Fanatics', url: 'https://sportsbook.fanatics.com/' },
  { id: 'thescore', name: 'theScore Bet', url: 'https://thescore.bet/' },
  { id: 'bet365', name: 'bet365', url: 'https://www.bet365.com/' },
];

/** Picked "Don't show betting": no Place a bet, and no nudge to link an app. */
export const NO_BETTING = 'none';

export const RESPONSIBLE_GAMING = '21+ and only where sports betting is legal. Gambling problem? Call 1-800-GAMBLER.';

export const sportsbookById = (id: string | null | undefined) => SPORTSBOOKS.find((b) => b.id === id) ?? null;

/** Betting only makes sense before and during a game, not once it's over. */
export const canBet = (game: Pick<Fixture, 'status'>) => game.status === 'scheduled' || game.status === 'live';

const key = ['sportsbook'] as const;

/**
 * Your linked betting app: its id, NO_BETTING, or null if you haven't picked.
 * Kept private (its own table, only you can read it). If the table isn't
 * there yet, this reads as "not picked" rather than failing.
 */
export function useSportsbook() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: [...key, userId ?? 'signed-out'],
    enabled: !!supabase && !!userId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await requireSupabase().from('betting_prefs').select('sportsbook').maybeSingle();
      if (error) return null;
      return (data?.sportsbook as string | undefined) ?? null;
    },
  });
}

/** Links a betting app (or NO_BETTING), or with null unlinks it. */
export function useSetSportsbook() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;
  const k = [...key, userId ?? 'signed-out'];
  return useMutation({
    mutationFn: async (id: string | null) => {
      if (!userId) throw new Error('Sign in first');
      const db = requireSupabase().from('betting_prefs');
      const { error } =
        id === null
          ? await db.delete().eq('user_id', userId)
          : await db.upsert({ user_id: userId, sportsbook: id, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: k });
      const before = queryClient.getQueryData<string | null>(k);
      queryClient.setQueryData(k, id);
      return { before };
    },
    onError: (_e, _v, ctx) => queryClient.setQueryData(k, ctx?.before ?? null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export interface GameOdds {
  /** The sportsbook the prices are from, e.g. "DraftKings". */
  book: string;
  home: number;
  away: number;
  draw?: number;
}

/** American odds as sportsbooks show them: +150, -120, EVEN for +100. */
export const formatOdds = (price: number) => (price === 100 ? 'EVEN' : price > 0 ? `+${price}` : `${price}`);

const okOdds = (o: unknown): GameOdds | null => {
  const v = o as Partial<GameOdds> | null;
  if (!v || typeof v.book !== 'string' || !Number.isFinite(v.home) || !Number.isFinite(v.away)) return null;
  return { book: v.book.slice(0, 40), home: Math.round(v.home!), away: Math.round(v.away!), ...(Number.isFinite(v.draw) ? { draw: Math.round(v.draw!) } : {}) };
};

/**
 * The game's odds, and its own page in your sportsbook, so Place a bet lands on
 * the game instead of the sportsbook's front page. Asked for as soon as the game
 * page shows, so the tap opens it straight away. The link is null when the
 * sportsbook doesn't list the game (then the button opens its home page); the
 * odds are your sportsbook's, or the first one that prices the game.
 */
export function useBetLink(game: Fixture, sportsbook: Sportsbook | null, on = true) {
  return useQuery({
    queryKey: ['bet-link', sportsbook?.id ?? 'any', game.externalId],
    enabled: !!supabase && on && canBet(game),
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<{ url: string | null; odds: GameOdds | null }> => {
      const { data, error } = await requireSupabase().functions.invoke<{ url?: unknown; odds?: unknown }>('bet-link', {
        body: { sportsbook: sportsbook?.id, leagueName: game.leagueName, home: game.homeTeamName, away: game.awayTeamName, startsAt: game.startsAt },
      });
      if (error) return { url: null, odds: null };
      const url = typeof data?.url === 'string' && /^https:\/\//i.test(data.url) ? data.url : null;
      return { url, odds: okOdds(data?.odds) };
    },
  });
}
