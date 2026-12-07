// Edge Function: search the catalog through the metadata provider.
// The app calls this instead of TMDB, so the provider key never ships in the app.
// Accepts GET ?q=... or POST {"q": "..."}. Signed-in users only (the
// function gateway checks the caller's JWT).
// Deploy: supabase functions deploy title-search
// Secret: supabase secrets set TMDB_READ_TOKEN=...
import { corsHeaders, json, readParam } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { ProviderError } from '../_shared/providers/types.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'Use GET or POST' }, 405);
  const query = (await readParam(req, 'q'))?.slice(0, 100) ?? '';
  if (!query.trim()) return json({ results: [] });

  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    return json({ results: await tmdb.searchTitles(query) });
  } catch (err) {
    const status = err instanceof ProviderError ? 502 : 500;
    console.error('title-search failed', err instanceof Error ? err.message : err);
    return json({ error: 'Search is unavailable right now' }, status);
  }
});
