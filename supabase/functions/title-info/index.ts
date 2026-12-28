// Edge Function: everything the title page needs in one call: details,
// where to watch it in the person's country, its trailer and a few pictures.
// POST {kind: "movie" | "show", externalId, country?: "US"} -> TitleDetails
// Deploy: supabase functions deploy title-info
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { ProviderError } from '../_shared/providers/types.ts';
import { parseDetailsRequest } from '../_shared/watch.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const request = parseDetailsRequest(await req.json().catch(() => null));
  if (!request) return json({ error: 'Send {kind: "movie" | "show", externalId}' }, 400);
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    return json(await tmdb.getDetails(request.kind, request.externalId, request.country, true));
  } catch (err) {
    const notFound = err instanceof ProviderError && err.status === 404;
    console.error('title-info failed', err instanceof Error ? err.message : err);
    return json({ error: notFound ? 'That title was not found' : 'Details are unavailable right now' }, notFound ? 404 : 502);
  }
});
