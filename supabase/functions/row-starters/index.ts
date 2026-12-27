// Edge Function: shows and films that fit a row's theme, so the person can
// tick the ones they loved when they make a row.
// POST {theme: "Murder mysteries", page?: 2, country?: 'US'} -> {results: ProviderTitle[]}
// Deploy: supabase functions deploy row-starters
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { parseStartersRequest, rowStarters } from '../_shared/watch.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const request = parseStartersRequest(await req.json().catch(() => null));
  if (!request) return json({ results: [] });
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    return json({ results: await rowStarters(tmdb, request.theme, 24, request.page, request.country) });
  } catch (err) {
    console.error('row-starters failed', err instanceof Error ? err.message : err);
    return json({ error: 'Suggestions are unavailable right now' }, 502);
  }
});
