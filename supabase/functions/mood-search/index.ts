// Edge Function: shows and films that fit a mood or theme the person typed
// into Search, like "murder mystery" or "funny sci-fi", as two rows.
// Accepts GET ?q=... or POST {"q": "..."} -> {understood: string[], shows: ProviderTitle[], movies: ProviderTitle[]}
// Deploy: supabase functions deploy mood-search
// Secret: TMDB_READ_TOKEN (the same one title-search uses)
import { corsHeaders, json, readParam } from '../_shared/http.ts';
import { moodSearch } from '../_shared/moods.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'Use GET or POST' }, 405);
  const query = (await readParam(req, 'q'))?.trim().slice(0, 100) ?? '';
  if (query.length < 2) return json({ understood: [], shows: [], movies: [] });
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    return json(await moodSearch(tmdb, query));
  } catch (err) {
    console.error('mood-search failed', err instanceof Error ? err.message : err);
    return json({ error: 'Recommendations are unavailable right now' }, 502);
  }
});
