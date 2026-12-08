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
