import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from './auth';
import { openTitle } from './openTitle';
import { requireSupabase, supabase } from './supabase';
import type { PickTitle } from './watch';

async function tvLink<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().functions.invoke<T>('tv-link', { body });
  if (error) throw error;
  if (!data) throw new Error('No answer from the server');
  return data;
}

/** "K7Q4MDX2" -> "K7Q4 MDX2", easier to read off a TV. */
export const spacedCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** What the TV's QR code opens on a phone. */
export const linkTvUrl = (code: string) => `couchclub://link-tv?code=${code}`;

/**
 * TV side of phone sign-in: gets a code, then checks every few seconds
 * whether a phone approved it, and signs in when it has. A fresh code is
 * fetched when the old one runs out.
 */
export function useTvSignIn(enabled: boolean) {
  const start = useQuery({
    queryKey: ['tv-link-code'],
    enabled: enabled && !!supabase,
    staleTime: 9 * 60 * 1000,
    refetchInterval: 9 * 60 * 1000,
    queryFn: () => tvLink<{ code: string; secret: string }>({ action: 'start' }),
  });
  const code = start.data;
  const poll = useQuery({
    queryKey: ['tv-link-poll', code?.code],
    enabled: enabled && !!code,
    refetchInterval: 3000,
    queryFn: async () => {
      const r = await tvLink<{ status: 'waiting' | 'expired' | 'approved'; tokenHash?: string }>({ action: 'poll', code: code!.code, secret: code!.secret });
      if (r.status === 'approved' && r.tokenHash) {
        const { error } = await requireSupabase().auth.verifyOtp({ token_hash: r.tokenHash, type: 'magiclink' });
        if (error) throw error;
      }
      if (r.status === 'expired') start.refetch();
      return r.status;
    },
  });
  return { code: code?.code, loading: start.isLoading, error: start.error ?? poll.error };
}

/** Phone side: approve the code shown on the TV. */
export function useApproveTv() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => tvLink<{ ok: true }>({ action: 'approve', code }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tv-linked'] }),
  });
}

/** Phone: whether this account has ever signed in a TV, so "Send to TV" has somewhere to go. */
export function useHasLinkedTv() {
  const { session } = useAuth();
  const q = useQuery({
    queryKey: ['tv-linked', session?.user.id],
    enabled: !!supabase && !!session && !Platform.isTV,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('tv_links').select('code').not('approved_at', 'is', null).limit(1);
      if (error) return false;
      return (data ?? []).length > 0;
    },
  });
  return q.data === true;
}

/** Phone: send a show to your TV, which opens it. */
export function useSendToTv() {
  const { session } = useAuth();
  return useMutation({
    mutationFn: async (t: PickTitle) => {
      const { error } = await requireSupabase().from('tv_casts').insert({
        user_id: session?.user.id,
        kind: t.kind,
        external_id: t.externalId,
        name: t.name.slice(0, 200),
        poster_path: t.posterPath ?? null,
      });
      if (error) throw error;
    },
  });
}

/** TV: watches for shows sent from the phone and opens each one as it arrives. */
export function useTvCasts() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const since = useRef(new Date().toISOString());
  const casts = useQuery({
    queryKey: ['tv-casts', session?.user.id],
    enabled: Platform.isTV && !!supabase && !!session,
    refetchInterval: 4000,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('tv_casts')
        .select('id, kind, external_id, name, poster_path, created_at')
        .is('opened_at', null)
        .gt('created_at', since.current)
        .order('created_at', { ascending: false })
        .limit(1);
      if (error) throw error;
      return data ?? [];
    },
  });
  const latest = casts.data?.[0];
  useEffect(() => {
    if (!latest) return;
    since.current = latest.created_at;
    requireSupabase().from('tv_casts').update({ opened_at: new Date().toISOString() }).eq('id', latest.id).then(() => {
      queryClient.invalidateQueries({ queryKey: ['tv-casts'] });
    });
    openTitle({ kind: latest.kind === 'movie' ? 'movie' : 'show', externalId: latest.external_id, name: latest.name, posterPath: latest.poster_path ?? undefined });
  }, [latest?.id]); // eslint-disable-line react-hooks/exhaustive-deps
}
