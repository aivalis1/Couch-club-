// Edge Function: the week's most-watched shows and films, for the
// "Trending movies" and "Trending shows" rows on Watch. With the services the
// person ticked under My services, only titles streaming on those (in their
// country); a row with too little on their services shows every service.
// POST {services?, country?} -> {movies, shows, results, onServices: {movie, show}}
// (results is both together, kept for app builds made before the split)
// POST {kind: 'movie' | 'show', page: 2..20, services?, country?} -> {results, page}
// (one row's next page, for its Refresh button)
// Deploy: supabase functions deploy trending
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import type { ProviderTitle } from '../_shared/providers/types.ts';
import { providerIdsFor } from '../_shared/services.ts';
import { parseTrendingFilter, parseTrendingPage } from '../_shared/watch.ts';

type Kind = 'movie' | 'show';
// Fewer than this on the person's services, and the row shows every service instead.
const ENOUGH = 4;

// TMDB's provider list per country hardly changes: keep it while this instance lives.
const providerCache = new Map<string, Promise<{ provider_id: number; provider_name: string }[]>>();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    const body = await req.json().catch(() => null);
    const { services, country } = parseTrendingFilter(body);

    const providerIds = async (kind: Kind): Promise<number[]> => {
      if (!services.length) return [];
      const key = `${kind}:${country}`;
      if (!providerCache.has(key)) {
        const list = tmdb.watchProviders(kind, country);
        list.catch(() => providerCache.delete(key));
        providerCache.set(key, list);
      }
      return providerIdsFor(await providerCache.get(key)!, services);
    };

    const one = parseTrendingPage(body);
    if (one) {
      const ids = await providerIds(one.kind);
      const list = ids.length ? await tmdb.trendingOn(one.kind, ids, country, one.page) : await tmdb.trendingOf(one.kind, one.page);
      return json({ results: list.slice(0, 20), page: one.page });
    }

    const row = async (kind: Kind): Promise<{ titles: ProviderTitle[]; onServices: boolean }> => {
      const ids = await providerIds(kind).catch(() => []);
      if (ids.length) {
        const mine = await tmdb.trendingOn(kind, ids, country).catch(() => []);
        if (mine.length >= ENOUGH) return { titles: mine.slice(0, 20), onServices: true };
      }
      return { titles: (await tmdb.trendingOf(kind)).slice(0, 20), onServices: false };
    };
    const [movies, shows] = await Promise.all([row('movie'), row('show')]);
    const results = movies.titles.flatMap((m, i) => [m, shows.titles[i]]).filter(Boolean).slice(0, 20);
    return json({
      movies: movies.titles,
      shows: shows.titles,
      results,
      onServices: { movie: movies.onServices, show: shows.onServices },
    });
  } catch (err) {
    console.error('trending failed', err instanceof Error ? err.message : err);
    return json({ error: 'Trending is unavailable right now' }, 502);
  }
});
