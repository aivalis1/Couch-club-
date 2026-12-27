import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from './auth';
import type { MoneyEntry } from './owner';
import { requireSupabase, supabase } from './supabase';

export type Ledger = 'income' | 'expenses';

export interface OwnerStats {
  people: number;
  people_7d: number;
  people_30d: number;
  active_7d: number;
  active_30d: number;
  friendships: number;
  /** What people did, this month and all time, the owner's own use left out. */
  usage: { kind: string; month: number; all: number }[];
  by_user: {
    name: string;
    email: string | null;
    joined: string;
    rows: number;
    posts: number;
    chats: number;
    friends: number;
    actions: number;
    last: string | null;
  }[];
  latest: { at: string; name: string; kind: string }[];
  /** Every account but the owner's, newest first. Missing until the sign-ups migration is applied. */
  signups?: {
    name: string;
    email: string | null;
    joined: string;
    /** How they signed up: email, apple or google. */
    via: string;
    /** False while an email sign-up hasn't clicked the confirm link. */
    confirmed: boolean;
    last_sign_in: string | null;
  }[];
  signups_by_month: { month: string; count: number }[];
}

const ownerKey = ['owner'] as const;

/** True only for the owner's account. The database decides; the app only hides the door. */
export function useIsOwner() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: [...ownerKey, 'is', userId ?? 'none'],
    enabled: !!supabase && !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await requireSupabase().rpc('is_owner');
      if (error) return false; // e.g. the owner migration isn't applied yet
      return data === true;
    },
  });
}

export function useLedger(ledger: Ledger, enabled: boolean) {
  return useQuery({
    queryKey: [...ownerKey, ledger],
    enabled,
    queryFn: async (): Promise<MoneyEntry[]> => {
      const db = requireSupabase();
      if (ledger === 'income') {
        const { data, error } = await db.from('income').select('id, received, category, amount, payer, note').order('received', { ascending: false });
        if (error) throw error;
        return data.map((r) => ({ id: r.id, date: r.received, category: r.category, amount: Number(r.amount), party: r.payer, note: r.note }));
      }
      const { data, error } = await db.from('expenses').select('id, paid, category, amount, vendor, note').order('paid', { ascending: false });
      if (error) throw error;
      return data.map((r) => ({ id: r.id, date: r.paid, category: r.category, amount: Number(r.amount), party: r.vendor, note: r.note }));
    },
  });
}

export function useOwnerStats(enabled: boolean) {
  return useQuery({
    queryKey: [...ownerKey, 'stats'],
    enabled,
    queryFn: async (): Promise<OwnerStats> => {
      const { data, error } = await requireSupabase().rpc('owner_stats');
      if (error) throw error;
      return data as OwnerStats;
    },
  });
}

export interface NewEntry {
  date: string;
  category: string;
  amount: number;
  party: string;
  note: string;
}

export function useLedgerActions(ledger: Ledger) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: [...ownerKey, ledger] });
  const blank = (s: string) => s.trim() || null;

  const add = useMutation({
    mutationFn: async (e: NewEntry) => {
      const db = requireSupabase();
      const { error } =
        ledger === 'income'
          ? await db.from('income').insert({ received: e.date, category: e.category, amount: e.amount, payer: blank(e.party), note: blank(e.note) })
          : await db.from('expenses').insert({ paid: e.date, category: e.category, amount: e.amount, vendor: blank(e.party), note: blank(e.note) });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await requireSupabase().from(ledger).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { add, remove };
}
