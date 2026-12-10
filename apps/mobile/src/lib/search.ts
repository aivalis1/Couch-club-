import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { SearchResult } from './catalog';
import { requireSupabase, supabase } from './supabase';

/** Returns `value` once it has stopped changing for `ms` milliseconds. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** Search needs at least two characters, so a single keypress on a TV remote doesn't fire a request. */
export const normalizeQuery = (q: string) => q.trim().replace(/\s+/g, ' ').slice(0, 100);
export const isSearchable = (q: string) => normalizeQuery(q).length >= 2;

async function searchTitles(query: string): Promise<SearchResult[]> {
  const { data, error } = await requireSupabase().functions.invoke<{ results: SearchResult[] }>('title-search', {
    body: { q: query },
  });
  if (error) throw error;
  return data?.results ?? [];
}

/** Live TMDB search through the title-search function, as the person types. */
export function useTitleSearch(rawQuery: string) {
  const query = normalizeQuery(useDebounced(rawQuery, 350));
  return useQuery({
    queryKey: ['title-search', query.toLowerCase()],
    queryFn: () => searchTitles(query),
    enabled: !!supabase && isSearchable(query),
    staleTime: 5 * 60 * 1000,
  });
}

export interface MoodResults {
  /** What the search understood, like ["Mystery", "murder"]. Empty when the query isn't a mood. */
  understood: string[];
  shows: SearchResult[];
  movies: SearchResult[];
}

const NO_MOOD: MoodResults = { understood: [], shows: [], movies: [] };

async function searchMood(query: string): Promise<MoodResults> {
  const { data, error } = await requireSupabase().functions.invoke<MoodResults>('mood-search', { body: { q: query } });
  if (error) throw error;
  return { understood: data?.understood ?? [], shows: data?.shows ?? [], movies: data?.movies ?? [] };
}

/** Shows and films that fit what the person typed, like "murder mystery", through the mood-search function. */
export function useMoodSearch(rawQuery: string) {
  const query = normalizeQuery(useDebounced(rawQuery, 350));
  return useQuery({
    queryKey: ['mood-search', query.toLowerCase()],
    queryFn: () => searchMood(query).catch(() => NO_MOOD),
    enabled: !!supabase && isSearchable(query),
    staleTime: 30 * 60 * 1000,
  });
}

const GENRE_LABELS = new Set([
  'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History',
  'Horror', 'Music', 'Mystery', 'Romance', 'Sci-fi', 'Thriller', 'War', 'Western', 'Reality', 'Kids',
]);
const fold = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Whether to show the mood rows above the title matches. A query that names
 * a genre ("murder mystery") is a mood; one that is a title's name
 * ("Breaking Bad") keeps its title matches on top, with the mood rows below.
 */
export function moodFirst(query: string, mood: Pick<MoodResults, 'understood'>, titles: Pick<SearchResult, 'name'>[]): boolean {
  if (!mood.understood.length) return false;
  if (mood.understood.some((u) => GENRE_LABELS.has(u))) return true;
  const q = fold(query);
  return !titles.slice(0, 5).some((t) => fold(t.name) === q || fold(t.name).startsWith(`${q} `));
}

/** "Mystery, murder" -> "Mystery · murder", for the heading over the mood rows. */
export const moodLabel = (understood: string[]) => understood.join(' · ');
