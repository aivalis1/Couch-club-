// Pure helpers for "Place a bet": find a game's own page in a sportsbook.
//
// The Odds API (the-odds-api.com) lists upcoming games with each sportsbook's
// link to that game. We match our game (from TheSportsDB) to theirs by the
// teams and the start time, and hand back the link for the person's sportsbook.

/** Our sportsbook ids (as in the app) to The Odds API's bookmaker keys. */
export const ODDS_BOOKMAKERS: Record<string, string> = {
  draftkings: 'draftkings',
  fanduel: 'fanduel',
  betmgm: 'betmgm',
  caesars: 'williamhill_us',
  fanatics: 'fanatics',
  thescore: 'espnbet',
};

/** Our league names to The Odds API's sport keys. */
const ODDS_SPORTS: [RegExp, string][] = [
  [/^nfl$|national football league/i, 'americanfootball_nfl'],
  [/^nba$|national basketball association/i, 'basketball_nba'],
  [/^wnba$/i, 'basketball_wnba'],
  [/^mlb$|major league baseball/i, 'baseball_mlb'],
  [/^nhl$|national hockey league/i, 'icehockey_nhl'],
  [/^ncaa ?(division ?i )?football|college football|^ncaaf$/i, 'americanfootball_ncaaf'],
  [/ncaa.*basketball|college basketball|^ncaab$/i, 'basketball_ncaab'],
  [/^mls$|major league soccer/i, 'soccer_usa_mls'],
  [/english premier league|^premier league$/i, 'soccer_epl'],
  [/^la ?liga$|spanish la liga/i, 'soccer_spain_la_liga'],
  [/^(italian )?serie a$/i, 'soccer_italy_serie_a'],
  [/^(german )?bundesliga$/i, 'soccer_germany_bundesliga'],
  [/^(french )?ligue 1$/i, 'soccer_france_ligue_one'],
  [/greek super ?league|super league greece/i, 'soccer_greece_super_league'],
  [/eredivisie/i, 'soccer_netherlands_eredivisie'],
  [/primeira liga|liga portugal/i, 'soccer_portugal_primeira_liga'],
  [/scottish premiership/i, 'soccer_spl'],
  [/champions league/i, 'soccer_uefa_champs_league'],
  [/europa league/i, 'soccer_uefa_europa_league'],
];

export const oddsSportKey = (leagueName: string | undefined) => ODDS_SPORTS.find(([re]) => leagueName && re.test(leagueName))?.[1];

// Words that differ between feeds ("FC Barcelona" v "Barcelona") and say nothing about which team.
const FILLER = new Set(['fc', 'cf', 'afc', 'sc', 'ac', 'fk', 'sk', 'cd', 'club', 'de', 'the', 'city', 'united', 'utd']);

/** A team name as plain words: no accents, punctuation or filler. */
export function nameWords(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w));
}

/** Same team: the shorter name's words are all in the longer one ("Lakers" and "Los Angeles Lakers"). */
export function sameTeam(a: string, b: string): boolean {
  const wa = nameWords(a);
  const wb = nameWords(b);
  if (!wa.length || !wb.length) return a.trim().toLowerCase() === b.trim().toLowerCase();
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  return short.every((w) => long.includes(w));
}

export interface OddsEvent {
  home_team: string;
  away_team: string;
  commence_time: string;
  bookmakers?: {
    key: string;
    title?: string;
    link?: string | null;
    markets?: { key?: string; link?: string | null; outcomes?: { name: string; price: number }[] }[];
  }[];
}

export interface BetGame {
  home: string;
  away: string;
  startsAt: string;
}

/** The sportsbook's own game, if it lists it: same teams (either way round), starting within 12 hours of ours. */
export function findEvent(events: OddsEvent[], game: BetGame): OddsEvent | undefined {
  const t = Date.parse(game.startsAt);
  return events.find((e) => {
    const near = !Number.isFinite(t) || Math.abs(Date.parse(e.commence_time) - t) <= 12 * 3600_000;
    const teams =
      (sameTeam(e.home_team, game.home) && sameTeam(e.away_team, game.away)) ||
      (sameTeam(e.home_team, game.away) && sameTeam(e.away_team, game.home));
    return near && teams;
  });
}

/** The link to the game in one sportsbook: its game page, else its match-winner market. Only that sportsbook's own https links. */
export function eventLink(event: OddsEvent, bookmakerKey: string): string | undefined {
  const book = event.bookmakers?.find((b) => b.key === bookmakerKey);
  const link = book?.link ?? book?.markets?.find((m) => m.link)?.link ?? undefined;
  return link && /^https:\/\//i.test(link) ? link : undefined;
}

/** Odds books in the order we fall back to when yours doesn't price the game. */
export const ODDS_FALLBACK = ['draftkings', 'fanduel', 'betmgm', 'espnbet', 'williamhill_us', 'fanatics'];

export interface GameOdds {
  /** The sportsbook the prices are from, e.g. "DraftKings". */
  book: string;
  /** American moneyline odds, e.g. -150 or 130. */
  home: number;
  away: number;
  draw?: number;
}

/**
 * The match-winner (moneyline) odds for our game, from your sportsbook if it
 * prices it, otherwise the first that does. Prices are matched to our home and
 * away teams by name, since the feed may list them the other way round.
 */
export function eventOdds(event: OddsEvent, game: BetGame, preferred?: string): GameOdds | undefined {
  const order = [...(preferred ? [preferred] : []), ...ODDS_FALLBACK.filter((k) => k !== preferred)];
  for (const key of order) {
    const book = event.bookmakers?.find((b) => b.key === key);
    const outcomes = book?.markets?.find((m) => (m.key ?? 'h2h') === 'h2h')?.outcomes ?? [];
    const price = (team: string) => outcomes.find((o) => o.name !== 'Draw' && sameTeam(o.name, team))?.price;
    const home = price(game.home);
    const away = price(game.away);
    if (!book || !Number.isFinite(home) || !Number.isFinite(away)) continue;
    const draw = outcomes.find((o) => o.name === 'Draw')?.price;
    return { book: (book.title ?? key).slice(0, 40), home: home!, away: away!, ...(Number.isFinite(draw) ? { draw } : {}) };
  }
  return undefined;
}

export interface BetLinkRequest extends BetGame {
  /** Your linked sportsbook; empty for just the odds. */
  sportsbook?: string;
  leagueName?: string;
}

export function parseBetLinkRequest(body: unknown): BetLinkRequest | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : undefined);
  const sportsbook = str(b.sportsbook, 30);
  const home = str(b.home, 120);
  const away = str(b.away, 120);
  const startsAt = str(b.startsAt, 40);
  if (!home || !away || !startsAt) return undefined;
  return { sportsbook, home, away, startsAt, leagueName: str(b.leagueName, 120) };
}
