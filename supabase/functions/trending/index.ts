// Edge Function: the week's most-watched shows and films, for the
// "Trending movies" and "Trending shows" rows on Watch. Shows are new series
// only: started in the last two years, no news, talk, reality or soaps. With the services the
// person ticked under My services, only titles streaming on those (in their
// country), each checked, even if that leaves the row short; the app has an
// Everywhere switch for the rest. Without services, every service.
// Only titles in English or the country's own language (_shared/languages.ts).
// POST {services?, country?, day?} -> {movies, shows, results, onServices: {movie, show}}
// (with day, YYYY-MM-DD, each row keeps most of its top 20 and rotates a few new titles in daily)
// (results is both together, kept for app builds made before the split)
// POST {kind: 'movie' | 'show', page: 2..20, services?, country?} -> {results, page}
// (one row's next page, for its Refresh button)
// Deploy: supabase functions deploy trending
import { corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { inLanguages, languagesFor } from '../_shared/languages.ts';
import type { ProviderTitle } from '../_shared/providers/types.ts';
import { providerIdsFor } from '../_shared/services.ts';
import { dailyTrending, keepStreamingOn, parseDay, parseTrendingFilter, parseTrendingPage, trendingOnServices } from '../_shared/watch.ts';

type Kind = 'movie' | 'show';
// TMDB pages read to find this week's trending titles on someone's services.
const PAGES = 5;
// Many trending shows are long-running or not series, so read further for
// the every-service Trending shows row and its Refresh pages.
const SHOW_PAGES = 12;
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

// Kept while this instance lives: TMDB's provider list per country hardly
// changes, and a row's whole list on some services lasts an hour.
const providerCache = new Map<string, Promise<{ provider_id: number; provider_name: string }[]>>();
const listCache = new Map<string, { at: number; list: Promise<ProviderTitle[]> }>();

const pages = (read: (page: number) => Promise<ProviderTitle[]>, count = PAGES) =>
  Promise.all(Array.from({ length: count }, (_, i) => read(i + 1).catch(() => []))).then((p) => p.flat());

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    const body = await req.json().catch(() => null);
    const { services, country } = parseTrendingFilter(body);

    // Trending is worldwide: only what's in the person's own languages.
    const mine = languagesFor(country);
    const own = (list: ProviderTitle[]) => list.filter((t) => inLanguages(t, mine));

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

    // Everything trending on these providers, best first: up to 100 titles.
    const onServices = (kind: Kind, ids: number[]): Promise<ProviderTitle[]> => {
      const key = `${kind}:${country}:${ids.join(',')}`;
      const hit = listCache.get(key);
      if (hit && Date.now() - hit.at < HOUR) return hit.list;
      // Films out in the last year; shows with an episode in the last month.
      const since = new Date(Date.now() - (kind === 'movie' ? 365 : 30) * DAY).toISOString().slice(0, 10);
      const list = Promise.all([
        pages((p) => tmdb.trendingOf(kind, p)),
        pages((p) => tmdb.popularOn(kind, ids, country, p)),
        pages((p) => tmdb.popularOn(kind, ids, country, p, since)),
      ])
        .then(([trending, available, recent]) => own(trendingOnServices(trending, available, recent)))
        // Check each title really streams on one of them.
        .then((all) => keepStreamingOn(all, ids, (t) => tmdb.streamingProviderIds(kind, t.externalId, country)));
      list.catch(() => listCache.delete(key));
      listCache.set(key, { at: Date.now(), list });
      return list;
    };

    // Trending new series on every service, best first, each once.
    const showsEverywhere = (): Promise<ProviderTitle[]> => {
      const key = 'show:all';
      const hit = listCache.get(key);
      if (hit && Date.now() - hit.at < HOUR) return hit.list;
      const list = pages((p) => tmdb.trendingOf('show', p), SHOW_PAGES).then((all) => trendingOnServices(all, all, []));
      list.catch(() => listCache.delete(key));
      listCache.set(key, { at: Date.now(), list });
      return list;
    };
    // One page of trending titles on every service.
    const everywhere = (kind: Kind, page: number): Promise<ProviderTitle[]> =>
      kind === 'show'
        ? showsEverywhere().then((all) => own(all).slice((page - 1) * 20, page * 20))
        : tmdb.trendingOf(kind, page).then(own);

    const one = parseTrendingPage(body);
    if (one) {
      const ids = await providerIds(one.kind);
      const list = ids.length
        ? (await onServices(one.kind, ids)).slice((one.page - 1) * 20, one.page * 20)
        : await everywhere(one.kind, one.page);
      return json({ results: list.slice(0, 20), page: one.page });
    }

    const day = parseDay(body);
    // With a day, the row is that day's mix from the top 40; without, the top 20.
    const pick = (kind: Kind, list: ProviderTitle[]) => (day ? dailyTrending(list.slice(0, 40), day, kind) : list.slice(0, 20));
    const row = async (kind: Kind): Promise<{ titles: ProviderTitle[]; onServices: boolean }> => {
      const ids = await providerIds(kind).catch(() => []);
      if (ids.length) {
        const mine = await onServices(kind, ids).catch(() => undefined);
        if (mine) return { titles: pick(kind, mine), onServices: true };
      }
      const top = day
        ? (await Promise.all([everywhere(kind, 1), everywhere(kind, 2).catch(() => [])])).flat()
        : await everywhere(kind, 1);
      return { titles: pick(kind, top), onServices: false };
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
