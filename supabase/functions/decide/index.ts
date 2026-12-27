// Edge Function: the titles behind "What to watch?", from the person's
// answers. With the services they ticked, only titles streaming on those.
// POST {kind: 'movie'|'show'|'any', mood, length: 'short'|'long'|'any', era: 'new'|'classic'|'any', services?, country?}
//   -> {results: ProviderTitle[], relaxed: ('length'|'era'|'services')[]}
// (relaxed lists the answers it let go of because too little fitted)
// Deploy: supabase functions deploy decide
// Secret: TMDB_READ_TOKEN (the same one title-search uses)
import { decide, parseDecideRequest } from '../_shared/decide.ts';
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import type { TitleKind } from '../_shared/providers/types.ts';
import { providerIdsFor } from '../_shared/services.ts';
import { keepStreamingOn, parseTrendingFilter } from '../_shared/watch.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const body = await req.json().catch(() => null);
  const answers = parseDecideRequest(body);
  if (!answers) return json({ error: 'Pick a mood' }, 400);
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    const { services, country } = parseTrendingFilter(body);
    const idsFor = async (kind: TitleKind) => (services.length ? providerIdsFor(await tmdb.watchProviders(kind, country), services) : []);
    const [movie, show] = await Promise.all([idsFor('movie'), idsFor('show')]);
    return json(
      await decide(tmdb, answers, { region: country, providerIds: { movie, show } }, (kind, titles, ids) =>
        keepStreamingOn(titles, ids, (t) => tmdb.streamingProviderIds(kind, t.externalId, country)),
      ),
    );
  } catch (err) {
    console.error('decide failed', err instanceof Error ? err.message : err);
    return json({ error: 'Picks are unavailable right now' }, 502);
  }
});
