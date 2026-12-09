import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from './auth';
import { feedKey, friendsKey, type Person } from './friendsApi';
import { requireSupabase, supabase } from './supabase';

/** What can be reported. */
export type ReportKind = 'post' | 'comment' | 'profile' | 'message';

export const REPORT_REASONS = ['Spam', 'Harassment or bullying', 'Hate speech', 'Sexual or violent content', 'Something else'] as const;

export const blocksKey = ['blocks'] as const;

/** The people you blocked, so you can unblock them. */
export function useBlocked() {
  const { session } = useAuth();
  const me = session?.user.id;
  return useQuery({
    queryKey: [...blocksKey, me],
    enabled: !!supabase && !!me,
    queryFn: async (): Promise<Person[]> => {
      const db = requireSupabase();
      const { data, error } = await db.from('blocks').select('blocked_id, created_at').order('created_at', { ascending: false });
      if (error) throw error;
      const ids = (data as { blocked_id: string }[]).map((r) => r.blocked_id);
      if (!ids.length) return [];
      const { data: profiles, error: profileError } = await db.from('profiles').select('id, display_name, username, avatar_url').in('id', ids);
      if (profileError) throw profileError;
      const byId = new Map((profiles as { id: string; display_name: string | null; username: string | null; avatar_url: string | null }[]).map((p) => [p.id, p]));
      return ids.map((id) => {
        const p = byId.get(id);
        return {
          id,
          name: p?.display_name || (p?.username ? `@${p.username}` : 'Couch Club member'),
          username: p?.username ?? null,
          avatarUrl: p?.avatar_url ?? null,
        };
      });
    },
  });
}

/** Ids of the people you blocked, for hiding them in lists. */
export function useBlockedIds(): Set<string> {
  return new Set((useBlocked().data ?? []).map((p) => p.id));
}

export function useSafetyActions() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const me = session?.user.id;
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: blocksKey }),
      queryClient.invalidateQueries({ queryKey: friendsKey }),
      queryClient.invalidateQueries({ queryKey: feedKey }),
      queryClient.invalidateQueries({ queryKey: ['post-comments'] }),
      queryClient.invalidateQueries({ queryKey: ['group-chat'] }),
      queryClient.invalidateQueries({ queryKey: ['messages'] }),
    ]);
  return {
    /** Blocks them: hides their posts, comments, chat and requests, and ends any friendship. */
    block: useMutation({
      onSettled: refresh,
      mutationFn: async (userId: string) => {
        const { error } = await requireSupabase().rpc('block_user', { p_user: userId });
        if (error) throw error;
      },
    }),
    unblock: useMutation({
      onSettled: refresh,
      mutationFn: async (userId: string) => {
        const { error } = await requireSupabase().from('blocks').delete().eq('blocker_id', me!).eq('blocked_id', userId);
        if (error) throw error;
      },
    }),
    /** Sends a report to the owner, who reviews it. */
    report: useMutation({
      mutationFn: async ({ kind, id, reason }: { kind: ReportKind; id: string; reason: string }) => {
        if (!me) throw new Error('Sign in first');
        const { error } = await requireSupabase().from('reports').insert({ reporter_id: me, target_kind: kind, target_id: id, reason: reason.slice(0, 500) });
        if (error) throw error;
      },
    }),
  };
}

/** Deletes the signed-in account and everything in it, then signs out on this device. */
export async function deleteAccount(): Promise<void> {
  const db = requireSupabase();
  const { data, error } = await db.functions.invoke<{ ok?: boolean; error?: string }>('delete-account', { body: {} });
  if (error) throw new Error("Couldn't delete your account. Check your connection and try again.");
  if (!data?.ok) throw new Error(data?.error ?? "Couldn't delete your account. Try again.");
  // The account is gone on the server; clear the saved sign-in here too.
  await db.auth.signOut({ scope: 'local' }).catch(() => undefined);
}

// ---------- Owner: reports ----------

export interface OwnerReport {
  id: string;
  createdAt: string;
  kind: string;
  targetId: string;
  reason: string;
  reporterName: string;
  authorId: string | null;
  authorName: string | null;
  content: string | null;
}

const ownerReportsKey = ['owner-reports'] as const;

export function useOwnerReports(enabled: boolean) {
  return useQuery({
    queryKey: ownerReportsKey,
    enabled: !!supabase && enabled,
    queryFn: async (): Promise<OwnerReport[]> => {
      const { data, error } = await requireSupabase().rpc('owner_reports');
      if (error) throw error;
      return (data as Record<string, string | null>[]).map((r) => ({
        id: r.id!,
        createdAt: r.created_at!,
        kind: r.target_kind!,
        targetId: r.target_id!,
        reason: r.reason ?? '',
        reporterName: r.reporter_name ?? 'Member',
        authorId: r.author_id,
        authorName: r.author_name,
        content: r.content,
      }));
    },
  });
}

export function useResolveReport() {
  const queryClient = useQueryClient();
  return useMutation({
    onSettled: () => queryClient.invalidateQueries({ queryKey: ownerReportsKey }),
    mutationFn: async ({ id, action }: { id: string; action: 'remove' | 'dismiss' }) => {
      const { error } = await requireSupabase().rpc('owner_resolve_report', { p_report: id, p_action: action });
      if (error) throw error;
    },
  });
}
