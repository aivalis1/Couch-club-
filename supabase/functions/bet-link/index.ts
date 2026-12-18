// Edge Function: the link to one game in your sportsbook, for "Place a bet".
// POST {sportsbook, leagueName, home, away, startsAt} -> {url} (the game's own page) or {url: null}
// The app opens the sportsbook's home page when there's no game link.
// Deploy: supabase functions deploy bet-link
// Secret: supabase secrets set ODDS_API_KEY=...  (free key from the-odds-api.com; without it, always {url: null})
import { corsHeaders, json } from '../_shared/http.ts';
import { ODDS_BOOKMAKERS, eventLink, findEvent, oddsSportKey, parseBetLinkRequest, type OddsEvent } from '../_shared/betLinks.ts';

// Each odds request uses up the key's monthly allowance, so a league's games
// are kept for 15 minutes and shared by everyone who taps in that time.
const CACHE_MS = 15 * 60_000;
const cache = new Map<string, { at: number; events: Promise<OddsEvent[]> }>();
const BOOKMAKERS = [...new Set(Object.values(ODDS_BOOKMAKERS))].join(',');

function leagueEvents(key: string, sport: string): Promise<OddsEvent[]> {
  const hit = cache.get(sport);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.events;
  const url = new URL(`https://api.the-odds-api.com/v4/sports/${sport}/odds/`);
  url.search = new URLSearchParams({ apiKey: key, bookmakers: BOOKMAKERS, markets: 'h2h', includeLinks: 'true' }).toString();
  const events = fetch(url).then(async (r) => {
    if (!r.ok) throw new Error(`odds feed ${r.status}`);
    return (await r.json()) as OddsEvent[];
  });
  cache.set(sport, { at: Date.now(), events });
  events.catch(() => cache.delete(sport));
  return events;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const request = parseBetLinkRequest(await req.json().catch(() => null));
  if (!request) return json({ error: 'Unknown request' }, 400);
  const key = Deno.env.get('ODDS_API_KEY');
  const bookmaker = ODDS_BOOKMAKERS[request.sportsbook];
  const sport = oddsSportKey(request.leagueName);
  if (!key || !bookmaker || !sport) return json({ url: null });
  try {
    const event = findEvent(await leagueEvents(key, sport), request);
    return json({ url: (event && eventLink(event, bookmaker)) ?? null });
  } catch (err) {
    console.error('bet-link failed', err instanceof Error ? err.message : err);
    return json({ url: null });
  }
});
