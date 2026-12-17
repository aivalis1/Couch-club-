import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from './auth';
import type { Fixture } from './sportsApi';
import { requireSupabase, supabase } from './supabase';

/** How long before kick-off to remind: 15 minutes (the default), an hour, or right at the start. */
export type ReminderLead = 0 | 15 | 60;

export const REMINDER_LEADS: { minutes: ReminderLead; label: string }[] = [
  { minutes: 15, label: '15 minutes before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 0, label: 'At kick-off' },
];

export const leadLabel = (minutes: number) => REMINDER_LEADS.find((l) => l.minutes === minutes)?.label ?? `${minutes} minutes before`;

/** Can still be reminded about: not started, not over, and the reminder time hasn't passed. */
export function canRemind(game: Pick<Fixture, 'status' | 'startsAt'>, now = Date.now()): boolean {
  if (game.status !== 'scheduled') return false;
  const t = new Date(game.startsAt).getTime();
  return Number.isFinite(t) && t > now;
}

/** The lead times that are still ahead, so an hour-before isn't offered 20 minutes out. */
export function leadsLeft(startsAt: string, now = Date.now()) {
  const t = new Date(startsAt).getTime();
  return REMINDER_LEADS.filter((l) => t - l.minutes * 60_000 > now);
}

/** Only what the game page needs, so the reminder (and its notification link) stays small. */
export function reminderGame(game: Fixture & { broadcasts?: string[] }) {
  const { externalId, homeTeamId, awayTeamId, homeTeamName, awayTeamName, homeBadge, awayBadge, startsAt, leagueName, venue, broadcasts } = game;
  return { externalId, homeTeamId, awayTeamId, homeTeamName, awayTeamName, homeBadge, awayBadge, startsAt, status: 'scheduled' as const, leagueName, venue, broadcasts };
}

const key = ['game-reminders'] as const;

/** Your reminders for games still to come: game id to minutes before. */
export function useGameReminders() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: [...key, userId ?? 'signed-out'],
    enabled: !!supabase && !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<Record<string, ReminderLead>> => {
      const { data, error } = await requireSupabase()
        .from('game_reminders')
        .select('game_id, minutes_before')
        .gt('starts_at', new Date().toISOString());
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.game_id, r.minutes_before as ReminderLead]));
    },
  });
}

/** Sets (or changes) a reminder for a game, or with `minutes: null` takes it off. */
export function useSetGameReminder() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user.id;
  const k = [...key, userId ?? 'signed-out'];
  return useMutation({
    mutationFn: async ({ game, minutes }: { game: Fixture; minutes: ReminderLead | null }) => {
      if (!userId) throw new Error('Sign in first');
      const db = requireSupabase().from('game_reminders');
      const { error } =
        minutes === null
          ? await db.delete().eq('user_id', userId).eq('game_id', game.externalId)
          : await db.upsert(
              { user_id: userId, game_id: game.externalId, starts_at: game.startsAt, minutes_before: minutes, game: reminderGame(game) },
              { onConflict: 'user_id,game_id' },
            );
      if (error) throw error;
    },
    // Show it at once; put it back if saving fails.
    onMutate: async ({ game, minutes }) => {
      await queryClient.cancelQueries({ queryKey: k });
      const before = queryClient.getQueryData<Record<string, ReminderLead>>(k);
      const next = { ...(before ?? {}) };
      if (minutes === null) delete next[game.externalId];
      else next[game.externalId] = minutes;
      queryClient.setQueryData(k, next);
      return { before };
    },
    onError: (_e, _v, ctx) => queryClient.setQueryData(k, ctx?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
