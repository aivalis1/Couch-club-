// Edge Function: search the catalog through the metadata provider.
// The app calls this instead of TMDB, so the provider key never ships in the app.
// Deploy: supabase functions deploy title-search
// Secret: supabase secrets set TMDB_READ_TOKEN=...
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { ProviderError } from '../_shared/providers/types.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'GET') return json({ error: 'Use GET' }, 405);
  const query = new URL(req.url).searchParams.get('q')?.slice(0, 100) ?? '';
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
