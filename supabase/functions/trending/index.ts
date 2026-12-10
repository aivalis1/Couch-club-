// Edge Function: the week's most-watched shows and films across every service,
// for the "Trending movies" and "Trending shows" rows on Watch.
// POST {} -> {movies: ProviderTitle[], shows: ProviderTitle[], results: ProviderTitle[]}
// (results is both together, kept for app builds made before the split)
// Deploy: supabase functions deploy trending
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    const [movies, shows] = await Promise.all([tmdb.trendingOf('movie'), tmdb.trendingOf('show')]);
    const top = (list: typeof movies) => list.slice(0, 20);
    const results = top(movies).flatMap((m, i) => [m, shows[i]]).filter(Boolean).slice(0, 20);
    return json({ movies: top(movies), shows: top(shows), results });
  } catch (err) {
    console.error('trending failed', err instanceof Error ? err.message : err);
    return json({ error: 'Trending is unavailable right now' }, 502);
  }
});
