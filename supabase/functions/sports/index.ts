// Edge Function: teams and games for Sports.
// POST {action: "search", q} | {action: "leagues"} | {action: "league", leagueId}
//    | {action: "schedule", teamId} | {action: "games", teamIds: [...]}
//    | {action: "live", leagues?: [...], until?: ISO time}  (games on now and starting before then, up to two days out; with where they're on)
//    | {action: "scores", games: [{id, leagueId?, home, away, startsAt}]}  (where posted games stand now, or how they ended)
// Deploy: supabase functions deploy sports
// Optional secret: supabase secrets set THESPORTSDB_KEY=... (the free key "123" is used otherwise)
import { corsHeaders, json } from '../_shared/http.ts';
import { BROWSE_LEAGUES, TheSportsDbProvider } from '../_shared/providers/thesportsdb.ts';
import { liveGames } from '../_shared/liveSports.ts';
import { gameScores } from '../_shared/scores.ts';
import { myGames, parseSportsRequest, teamSchedule } from '../_shared/sports.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const request = parseSportsRequest(await req.json().catch(() => null));
  if (!request) return json({ error: 'Unknown request' }, 400);
  const sdbKey = Deno.env.get('THESPORTSDB_KEY') || '123';
  const sdb = new TheSportsDbProvider(sdbKey);
  try {
    switch (request.action) {
      case 'search':
        return json({ teams: await sdb.searchTeams(request.q) });
      case 'leagues':
        return json({ leagues: BROWSE_LEAGUES });
      case 'league':
        return json({ teams: await sdb.teamsInLeague(request.leagueId) });
      case 'schedule':
        return json(await teamSchedule(sdb, request.teamId));
      case 'games':
        return json(await myGames(sdb, request.teamIds));
      case 'live':
        return json(await liveGames(fetch, request.leagueIds, Date.now(), request.until));
      case 'scores':
        return json({ scores: await gameScores(fetch, sdbKey, request.games) });
    }
  } catch (err) {
    console.error('sports failed', err instanceof Error ? err.message : err);
    return json({ error: 'Sports data is unavailable right now' }, 502);
  }
});
