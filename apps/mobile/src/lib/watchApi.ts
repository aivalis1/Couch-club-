import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { LiveSportsRules } from './liveRules';
import { boardKey, importTitle, useBoard } from './boardApi';
import { toBoardTitle, type SearchResult, type TitleRow } from './catalog';
import type { Answers, DecideResult, Relaxed } from './decide';
import { useProfile } from './profileApi';
import { useRefresh } from './refresh';
import { useFriendLoves } from './friendsApi';
import { requireSupabase, supabase } from './supabase';
import { fromBoardTitle, fromSearchResult, refKey, toWatchRows, type Offer, type PickTitle, type TitleRef, type WatchRow } from './watch';

const HOUR = 60 * 60 * 1000;

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().functions.invoke<T>(name, { body });
  if (error) throw error;
  if (!data) throw new Error('No answer from the server');
  return data;
}

// ---------- The person's marks: Saved, Loved it, Not for me ----------

export interface LibraryEntry {
  titleId: string;
  title: PickTitle;
  saved: boolean;
  loved: boolean;
  notForMe: boolean;
  /** Tapped Watch and hasn't said they're done. */
  watching: boolean;
  watched: boolean;
}

interface LibraryRow {
  title_id: string;
  saved: boolean;
  favorite: boolean;
  status: string | null;
  updated_at: string;
  titles: TitleRow | null;
}

export const libraryKey = ['library'] as const;

async function fetchLibrary(): Promise<LibraryEntry[]> {
  // Only your own: group mates' entries can be readable too, and must not land in your Saved.
  const { data: auth } = await requireSupabase().auth.getSession();
  const me = auth.session?.user.id;
  if (!me) return [];
  const { data, error } = await requireSupabase()
    .from('library_entries')
    .select('title_id, saved, favorite, status, updated_at, titles ( id, kind, name, year, poster_path, external_ids ( provider, external_id ) )')
    .eq('user_id', me)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as LibraryRow[]).flatMap((r) => {
    const title = r.titles ? fromBoardTitle(toBoardTitle(r.titles)) : undefined;
    if (!title) return [];
    return [{ titleId: r.title_id, title, saved: r.saved, loved: r.favorite, notForMe: r.status === 'gave_up', watching: r.status === 'watching', watched: r.status === 'watched' }];
  });
}

/** Everything the person has saved, loved or turned down; their own rows only (row-level security). */
export function useLibrary() {
  return useQuery({ queryKey: libraryKey, queryFn: supabase ? fetchLibrary : async () => [] as LibraryEntry[] });
}

/** Looks up the person's marks on one title. */
export function useMarks(ref: TitleRef | undefined) {
  const library = useLibrary();
  const entry = ref ? library.data?.find((e) => refKey(e.title) === refKey(ref)) : undefined;
  return { saved: !!entry?.saved, loved: !!entry?.loved, notForMe: !!entry?.notForMe, watching: !!entry?.watching, entry };
}

/**
 * The two rows at the top of Watch. The app can't see what plays inside a streaming app,
 * so "Continue watching" is what you opened with Watch and haven't marked done,
 * and "Watchlist" is what you saved and haven't started.
 */
export function useMyQueue() {
  const library = useLibrary();
  const all = library.data ?? [];
  return {
    ...library,
    continueWatching: all.filter((e) => e.watching).map((e) => e.title),
    watchNext: all.filter((e) => e.saved && !e.watching && !e.watched && !e.notForMe).map((e) => e.title),
  };
}

async function myId(): Promise<string> {
  const { data } = await requireSupabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Sign in first');
  return id;
}

type Mark = { saved?: boolean; favorite?: boolean; status?: 'watching' | 'watched' | 'gave_up' | null };

async function setMark(title: TitleRef, mark: Mark): Promise<string> {
  const titleId = await importTitle(title);
  const db = requireSupabase();
  const { error } = await db
    .from('library_entries')
    .upsert({ user_id: await myId(), title_id: titleId, ...mark, updated_at: new Date().toISOString() }, { onConflict: 'user_id,title_id' });
  if (error) throw error;
  return titleId;
}

export function useTitleActions() {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: libraryKey }), queryClient.invalidateQueries({ queryKey: boardKey })]);
  const mutation = <A,>(fn: (a: A) => Promise<unknown>) => useMutation({ mutationFn: fn, onSettled: refresh });

  return {
    /** Save: onto the Watchlist, even if they'd watched it or turned it down before. */
    setSaved: mutation(async ({ title, saved }: { title: PickTitle; saved: boolean }) => {
      const titleId = await setMark(title, { saved });
      if (!saved) return;
      // Those marks keep a title off the Watchlist. Started (watching) stays: it's on Continue watching.
      const { error } = await requireSupabase()
        .from('library_entries')
        .update({ status: null })
        .eq('user_id', await myId())
        .eq('title_id', titleId)
        .in('status', ['watched', 'gave_up']);
      if (error) throw error;
    }),
    /** "Loved it": remembered for good, and, from a row, teaches that row. */
    setLoved: mutation(async ({ title, loved, rowId }: { title: PickTitle; loved: boolean; rowId?: string }) => {
      const titleId = await setMark(title, loved ? { favorite: true, status: 'watched' } : { favorite: false });
      if (rowId) {
        const db = requireSupabase();
        const { error } = loved
          ? await db.rpc('add_to_shelf', { p_shelf: rowId, p_title: titleId })
          : await db.from('shelf_items').delete().eq('shelf_id', rowId).eq('title_id', titleId);
        if (error) throw error;
      }
    }),
    /** Tapped Watch: goes on Continue watching until they say they're done. */
    startWatching: mutation(({ title }: { title: PickTitle }) => setMark(title, { status: 'watching' })),
    /** Done watching: off Continue watching (and off Watchlist). */
    finishWatching: mutation(({ title }: { title: PickTitle }) => setMark(title, { status: 'watched' })),
    /** "Not for me": never suggested again, anywhere. */
    setNotForMe: mutation(({ title, notForMe }: { title: PickTitle; notForMe: boolean }) =>
      setMark(title, notForMe ? { status: 'gave_up', favorite: false } : { status: null }),
    ),
  };
}

// ---------- Rows ----------

/** The Watch tab's rows, built from the person's categories and shelves. */
export function useWatchRows() {
  const board = useBoard();
  return { ...board, rows: board.data ? toWatchRows(board.data) : [] };
}

/** Today's date on this device, as YYYY-MM-DD. */
export function localDay(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Each title once, first time it appears. */
function uniqueRefs(refs: TitleRef[]): TitleRef[] {
  const seen = new Set<string>();
  return refs.filter((r) => !seen.has(refKey(r)) && !!seen.add(refKey(r))).map(({ kind, externalId }) => ({ kind, externalId }));
}

/**
 * Watch-next picks for one row: a fresh mix each day, with titles friends
 * loved and new releases that fit the row first. Leaves out anything marked
 * Not for me, saved, watched, loved or started, and what's on your other rows.
 * `more.refresh(onScreen)` swaps in new picks: nothing the row has shown
 * before, nothing already on one of your rows, and nothing you've saved or
 * watched. `more.startOver()` goes back to the row's first picks.
 */
export function useRowPicks(row: WatchRow | undefined) {
  const library = useLibrary();
  const board = useBoard();
  const friendLoves = useFriendLoves();
  const notForMe = (library.data ?? []).filter((e) => e.notForMe).map((e) => e.title);
  // Saved, watched, loved or started: no need to suggest it again.
  const marked = (library.data ?? []).filter((e) => e.saved || e.watched || e.loved || e.watching).map((e) => e.title);
  const friendLoved = uniqueRefs((friendLoves.data ?? []).map((g) => g.title));
  const country = useProfile().data?.country ?? 'US';
  const seeds = row?.seeds ?? [];
  const seedKey = seeds.map(refKey).join(',');
  const excludeKey = [...notForMe, ...marked].map(refKey).sort().join(',');
  const friendKey = friendLoved.map(refKey).sort().join(',');
  // Today's date where the person is: a new mix each day.
  const day = localDay();
  const more = useRefresh(`row:${row?.id ?? ''}:${seedKey}`);
  const { round, seen } = more;
  const query = useQuery({
    queryKey: ['row-picks', row?.name, row?.categoryName, country, seedKey, excludeKey, round, day, friendKey],
    // Waits for friends' loves (or for them to fail), so the row doesn't reshuffle when they arrive.
    enabled: seeds.length > 0 && !library.isPending && !(friendLoves.isPending && friendLoves.fetchStatus === 'fetching'),
    staleTime: 6 * HOUR,
    // While new picks load, the row keeps showing the old ones.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (!supabase) return round ? [] : seeds; // demo mode: show what the row learned from
      const onMyRows = board.data ? toWatchRows(board.data).flatMap((r) => r.seeds).filter((t) => !seeds.some((s) => refKey(s) === refKey(t))) : [];
      const { results } = await invoke<{ results: SearchResult[] }>('row-suggestions', {
        seeds: seeds.map(({ kind, externalId }) => ({ kind, externalId })),
        // Seen titles go in exclude too, so a server from before Refresh still leaves them out.
        exclude: uniqueRefs([...notForMe, ...seen, ...onMyRows, ...marked]).slice(0, 500),
        shown: seen,
        round,
        day,
        friendLoved: friendLoved.slice(0, 100),
        // What the row is about, so a Nature row gets nature and not just any documentary.
        name: row?.name,
        chip: row?.categoryName,
        // Picks come in English or the country's own language, unless the row says otherwise.
        country,
      });
      return results.map(fromSearchResult);
    },
  });
  return { ...query, more };
}

/** The week's most-watched films and shows across every service, as two lists. */
/** The services ticked under My services and the person's country, for narrowing trending. */
export function useTrendingFilter() {
  const profile = useProfile();
  const services = [...(profile.data?.myServices ?? [])].sort();
  return { services, country: profile.data?.country ?? 'US', ready: !profile.isPending };
}

/**
 * This week's trending films and shows. With services ticked under My
 * services, only what streams on them; `onServices` says, per row, whether
 * that worked or the row fell back to every service.
 */
export function useTrending() {
  const { services, country, ready } = useTrendingFilter();
  const library = useLibrary();
  // A new mix each day: most of the top titles stay, a few new ones rotate in.
  const day = localDay();
  const query = useQuery({
    queryKey: ['trending', 'split', services.join(','), country, day],
    enabled: !!supabase && ready,
    staleTime: 6 * HOUR,
    queryFn: async () => {
      const data = await invoke<{
        movies?: SearchResult[];
        shows?: SearchResult[];
        results?: SearchResult[];
        onServices?: { movie?: boolean; show?: boolean };
      }>('trending', services.length ? { services, country, day } : { day });
      // A server from before the split only sends results: sort that by kind instead.
      const movies = data.movies ?? (data.results ?? []).filter((r) => r.kind === 'movie');
      const shows = data.shows ?? (data.results ?? []).filter((r) => r.kind === 'show');
      return {
        movies: movies.map(fromSearchResult),
        shows: shows.map(fromSearchResult),
        onServices: { movie: !!data.onServices?.movie, show: !!data.onServices?.show },
      };
    },
  });
  // Nothing you've saved, watched, loved, started or turned down.
  const data = useMemo(() => {
    if (!query.data) return undefined;
    const skip = new Set(
      (library.data ?? []).filter((e) => e.saved || e.watched || e.loved || e.watching || e.notForMe).map((e) => refKey(e.title)),
    );
    const keep = (t: PickTitle) => !skip.has(refKey(t));
    return { ...query.data, movies: query.data.movies.filter(keep), shows: query.data.shows.filter(keep) };
  }, [query.data, library.data]);
  return { ...query, data };
}

/**
 * More of this week's trending films or shows, for the row's Refresh button:
 * round 1 is TMDB's page 2, and so on, leaving out what the row already
 * showed and anything marked Not for me. Round 0 has no data; the row shows
 * `useTrending`'s first page then. `onServices` keeps the row on the
 * person's services; `fetchFirst` fetches round 0 too, for when the row has
 * been switched away from what `useTrending` brought (Your apps or Everywhere).
 */
export function useMoreTrending(kind: 'movie' | 'show', onServices: boolean, fetchFirst = false) {
  const library = useLibrary();
  const filter = useTrendingFilter();
  const services = onServices ? filter.services : [];
  const more = useRefresh(`trending:${kind}:${services.join(',')}`);
  const { round, seen } = more;
  const query = useQuery({
    queryKey: ['trending', kind, round, services.join(','), filter.country],
    enabled: !!supabase && (round > 0 || fetchFirst),
    staleTime: 6 * HOUR,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const data = await invoke<{ results?: SearchResult[]; page?: number }>(
        'trending',
        services.length ? { kind, page: round + 1, services, country: filter.country } : { kind, page: round + 1 },
      );
      // A server from before Refresh answers without a page: it has nothing more to give.
      if (data.page === undefined) return [];
      const skip = new Set([...seen, ...(library.data ?? []).filter((e) => e.notForMe).map((e) => e.title)].map(refKey));
      return (data.results ?? []).map(fromSearchResult).filter((t) => !skip.has(refKey(t)));
    },
  });
  return { ...query, more };
}

/** Shows and films that fit a row's name, to tick when making the row. */
export function useRowStarters(theme: string, page = 1) {
  const clean = theme.trim().replace(/\s+/g, ' ');
  const country = useProfile().data?.country ?? 'US';
  return useQuery({
    queryKey: ['row-starters', clean.toLowerCase(), page, country],
    enabled: !!supabase && clean.length >= 2,
    staleTime: 24 * HOUR,
    queryFn: async () => (await invoke<{ results: SearchResult[] }>('row-starters', { theme: clean, page, country })).results.map(fromSearchResult),
  });
}

/** Titles that fit the answers to "What to watch?", on the person's services unless `everywhere`. */
export function useDecide(answers: Answers | undefined, everywhere: boolean) {
  const filter = useTrendingFilter();
  const services = everywhere ? [] : filter.services;
  return useQuery({
    queryKey: ['decide', answers, services.join(','), filter.country],
    enabled: !!supabase && !!answers && filter.ready,
    staleTime: HOUR,
    queryFn: () => invoke<{ results: DecideResult[]; relaxed: Relaxed[] }>('decide', { ...answers, services, country: filter.country }),
  });
}

export interface TitleInfo extends PickTitle {
  genres: string[];
  runtimeMinutes?: number;
  trailerKey?: string;
  /** More pictures from it, with no writing on them, for the TV's reels. */
  stills?: string[];
  watchLink?: string;
  offers: Offer[];
}

/** Details, where to watch and the trailer for one title. */
export function useTitleInfo(ref: TitleRef | undefined, country = 'US') {
  return useQuery({
    queryKey: ['title-info', ref ? refKey(ref) : '', country],
    enabled: !!supabase && !!ref,
    staleTime: 12 * HOUR,
    queryFn: () => invoke<TitleInfo>('title-info', { kind: ref!.kind, externalId: ref!.externalId, country }),
  });
}

export interface RowDraft {
  name: string;
  /** An existing category, or a new one by name. */
  categoryId?: string;
  newCategory?: string;
  picks: PickTitle[];
}

/** Making, changing and deleting rows. */
export function useRowActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: boardKey });
  const db = () => requireSupabase();

  async function categoryFor(draft: RowDraft): Promise<string> {
    if (draft.categoryId) return draft.categoryId;
    const name = (draft.newCategory ?? '').trim() || 'My rows';
    const { data: existing } = await db().from('categories').select('id, name, position');
    const same = (existing ?? []).find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (same) return same.id;
    const position = Math.max(-1, ...(existing ?? []).map((c) => c.position)) + 1;
    const { data, error } = await db().from('categories').insert({ user_id: await myId(), name, position }).select('id').single();
    if (error) throw error;
    return data.id;
  }

  async function addPicks(shelfId: string, picks: PickTitle[]) {
    for (const pick of picks) {
      const titleId = await importTitle(pick);
      const { error } = await db().rpc('add_to_shelf', { p_shelf: shelfId, p_title: titleId });
      if (error) throw error;
    }
  }

  return {
    createRow: useMutation({
      onSettled: refresh,
      mutationFn: async (draft: RowDraft) => {
        const categoryId = await categoryFor(draft);
        const { data: shelves } = await db().from('shelves').select('position').eq('category_id', categoryId);
        const position = Math.min(1, ...(shelves ?? []).map((s) => s.position)) - 1; // new rows go on top
        const { data, error } = await db()
          .from('shelves')
          .insert({ user_id: await myId(), category_id: categoryId, name: draft.name.trim() || 'New row', position })
          .select('id')
          .single();
        if (error) throw error;
        await addPicks(data.id, draft.picks);
        return { id: data.id as string, categoryId };
      },
    }),
    updateRow: useMutation({
      onSettled: refresh,
      mutationFn: async ({ row, draft }: { row: WatchRow; draft: RowDraft }) => {
        const categoryId = await categoryFor(draft);
        const { error } = await db().from('shelves').update({ name: draft.name.trim() || row.name, category_id: categoryId }).eq('id', row.id);
        if (error) throw error;
        const keep = new Set(draft.picks.map(refKey));
        const had = new Set(row.seeds.map(refKey));
        // Removing a loved title: find its catalog id through its TMDB id.
        const removed = row.seeds.filter((s) => !keep.has(refKey(s)));
        if (removed.length) {
          const { data: ids } = await db()
            .from('external_ids')
            .select('title_id, external_id')
            .eq('provider', 'tmdb')
            .in('external_id', removed.map((r) => r.externalId));
          const titleIds = (ids ?? []).map((i) => i.title_id);
          if (titleIds.length) {
            const { error: delError } = await db().from('shelf_items').delete().eq('shelf_id', row.id).in('title_id', titleIds);
            if (delError) throw delError;
          }
        }
        await addPicks(row.id, draft.picks.filter((p) => !had.has(refKey(p))));
        return { id: row.id, categoryId };
      },
    }),
    /** Makes or changes a live sports row. It lives under a Sports chip, made if needed. */
    saveLiveRow: useMutation({
      onSettled: refresh,
      mutationFn: async ({ row, name, rules }: { row?: WatchRow; name: string; rules: LiveSportsRules }) => {
        const title = name.trim() || 'Live sports';
        if (row) {
          const { error } = await db().from('shelves').update({ name: title, rules }).eq('id', row.id);
          if (error) throw error;
          return { id: row.id, categoryId: row.categoryId };
        }
        const categoryId = await categoryFor({ name: title, newCategory: 'Sports', picks: [] });
        const { data: shelves } = await db().from('shelves').select('position').eq('category_id', categoryId);
        const position = Math.min(1, ...(shelves ?? []).map((s) => s.position)) - 1;
        const { data, error } = await db()
          .from('shelves')
          .insert({ user_id: await myId(), category_id: categoryId, name: title, position, rules })
          .select('id')
          .single();
        if (error) throw error;
        return { id: data.id as string, categoryId };
      },
    }),
    deleteRow: useMutation({
      onSettled: refresh,
      mutationFn: async ({ row }: { row: WatchRow }) => {
        const { error } = await db().from('shelves').delete().eq('id', row.id);
        if (error) throw error;
        // A chip with no rows left goes too.
        const { count } = await db().from('shelves').select('id', { count: 'exact', head: true }).eq('category_id', row.categoryId);
        if (count === 0) await db().from('categories').delete().eq('id', row.categoryId);
      },
    }),
  };
}
