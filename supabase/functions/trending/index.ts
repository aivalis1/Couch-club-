// Edge Function: the week's most-watched shows and films across every service,
// for the "Trending everywhere" row on Watch.
// POST {} -> {results: ProviderTitle[]}
// Deploy: supabase functions deploy trending
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    return json({ results: (await tmdb.trending()).slice(0, 20) });
  } catch (err) {
    console.error('trending failed', err instanceof Error ? err.message : err);
    return json({ error: 'Trending is unavailable right now' }, 502);
  }
});
