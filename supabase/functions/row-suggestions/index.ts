// Edge Function: watch-next picks for one of the person's rows.
// POST {seeds: [{kind, externalId}], exclude: [{kind, externalId}], shown?, round?, day?: 'YYYY-MM-DD', friendLoved?: [{kind, externalId}], name?, chip?, country?}
// (name and chip are the row's: "Nature" keeps its picks about nature; see _shared/topics.ts)
// Returns {results: ProviderTitle[]}, best match first. Signed-in users only
// (the function gateway checks the caller's JWT).
// Deploy: supabase functions deploy row-suggestions
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { parseSuggestionsRequest, rowSuggestions } from '../_shared/watch.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const request = parseSuggestionsRequest(await req.json().catch(() => null));
  if (!request) return json({ results: [] });
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    return json({ results: await rowSuggestions(tmdb, request) });
  } catch (err) {
    console.error('row-suggestions failed', err instanceof Error ? err.message : err);
    return json({ error: 'Suggestions are unavailable right now' }, 502);
  }
});
