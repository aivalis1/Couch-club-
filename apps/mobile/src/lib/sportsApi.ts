import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from './auth';
import type { LiveGame } from './liveSports';
import { requireSupabase, supabase } from './supabase';

export interface Team {
  externalId: string;
  name: string;
  shortName?: string;
  badgeUrl?: string;
  leagueName?: string;
  sport?: string;
}

export interface Fixture {
  externalId: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeTeamName: string;
  awayTeamName: string;
  homeBadge?: string;
  awayBadge?: string;
  startsAt: string;
  status: 'scheduled' | 'live' | 'final' | 'postponed';
  homeScore?: number;
  awayScore?: number;
  leagueName?: string;
  venue?: string;
}

export interface League {
  id: string;
  name: string;
  sport: string;
}

const HOUR = 60 * 60 * 1000;

export async function sports<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().functions.invoke<T>('sports', { body });
  if (error) throw error;
  if (!data) throw new Error('No answer from the server');
  return data;
}

export const followsKey = ['team-follows'] as const;

/** The teams the person follows. */
export function useFollows() {
  const { session } = useAuth();
  return useQuery({
    queryKey: [...followsKey, session?.user.id],
    enabled: !!supabase && !!session,
    queryFn: async (): Promise<Team[]> => {
      const { data, error } = await requireSupabase()
        .from('team_follows')
        .select('team_external_id, name, short_name, badge_url, league_name, sport')
        .order('created_at');
      if (error) throw error;
      return (data ?? []).map((r) => ({
        externalId: r.team_external_id,
        name: r.name,
        shortName: r.short_name ?? undefined,
        badgeUrl: r.badge_url ?? undefined,
        leagueName: r.league_name ?? undefined,
        sport: r.sport ?? undefined,
      }));
    },
  });
}

export function useFollowActions() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: followsKey }), queryClient.invalidateQueries({ queryKey: ['my-games'] })]);
  return {
    follow: useMutation({
      onSettled: refresh,
      mutationFn: async (t: Team) => {
        const { error } = await requireSupabase().from('team_follows').upsert({
          user_id: session?.user.id,
          team_external_id: t.externalId,
          name: t.name.slice(0, 80),
          short_name: t.shortName?.slice(0, 20) ?? null,
          badge_url: t.badgeUrl ?? null,
          league_name: t.leagueName?.slice(0, 80) ?? null,
          sport: t.sport?.slice(0, 40) ?? null,
        });
        if (error) throw error;
      },
    }),
    unfollow: useMutation({
      onSettled: refresh,
      mutationFn: async (t: Pick<Team, 'externalId'>) => {
        const { error } = await requireSupabase().from('team_follows').delete().eq('team_external_id', t.externalId);
        if (error) throw error;
      },
    }),
  };
}

export function useTeamSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ['team-search', q.toLowerCase()],
    enabled: !!supabase && q.length >= 2,
    staleTime: 24 * HOUR,
    queryFn: async () => (await sports<{ teams: Team[] }>({ action: 'search', q })).teams,
  });
}

export function useLeagues() {
  return useQuery({
    queryKey: ['leagues'],
    enabled: !!supabase,
    staleTime: 24 * HOUR,
    queryFn: async () => (await sports<{ leagues: League[] }>({ action: 'leagues' })).leagues,
  });
}

export function useLeagueTeams(leagueId: string | undefined) {
  return useQuery({
    queryKey: ['league-teams', leagueId],
    enabled: !!supabase && !!leagueId,
    staleTime: 24 * HOUR,
    queryFn: async () => (await sports<{ teams: Team[] }>({ action: 'league', leagueId })).teams,
  });
}

export function useSchedule(teamId: string | undefined) {
  return useQuery({
    queryKey: ['schedule', teamId],
    enabled: !!supabase && !!teamId,
    staleTime: 10 * 60 * 1000,
    queryFn: () => sports<{ live: Fixture[]; next: Fixture[]; past: Fixture[] }>({ action: 'schedule', teamId }),
  });
}

/** Games for every followed team: on now, and coming up. */
export function useMyGames() {
  const follows = useFollows();
  const ids = (follows.data ?? []).map((t) => t.externalId);
  return useQuery({
    queryKey: ['my-games', ids.join(',')],
    enabled: !!supabase && ids.length > 0,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    queryFn: () => sports<{ live: Fixture[]; next: Fixture[] }>({ action: 'games', teamIds: ids }),
  });
}

/** "Tonight 8:00 PM", "Tomorrow 3:00 PM", "Sat, Dec 12 · 1:30 PM" in the person's time zone. */
export function kickoffLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / (24 * HOUR));
  if (diff === 0) return d.getHours() >= 17 ? `Tonight ${time}` : `Today ${time}`;
  if (diff === 1) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${time}`;
}

/** The score line for a finished or live game, or undefined before it starts. */
export function scoreLine(f: Pick<Fixture, 'homeScore' | 'awayScore'>): string | undefined {
  return f.homeScore == null || f.awayScore == null ? undefined : `${f.homeScore} - ${f.awayScore}`;
}

/** Midnight at the end of tomorrow, on this device's clock: how far ahead the Live sports row looks. */
export function endOfTomorrow(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
}

/** Games on now, and the rest of today's and tomorrow's, in these leagues, with the channels showing them. Checked every minute. */
export function useLiveGames(leagueIds: string[], enabled = true) {
  const ids = [...leagueIds].sort();
  // Keyed by the day, so after midnight the row moves on to the next day.
  const until = endOfTomorrow().toISOString();
  return useQuery({
    queryKey: ['live-games', ids.join(','), until],
    enabled: !!supabase && enabled && ids.length > 0,
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    queryFn: () => sports<{ live: LiveGame[]; soon: LiveGame[] }>({ action: 'live', leagues: ids, until }),
  });
}
