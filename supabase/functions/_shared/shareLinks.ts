// Shared links on https://share.couchclubtv.com. Each one is a small page whose
// preview shows that show, game or team with Couch Club's branding, and which
// sends the person who taps it on to Couch Club. The app writes these links in
// apps/mobile/src/lib/shareLinks.ts; keep the two in step.
//   /show/81723/the-gilded-age   /movie/603/the-matrix   (the words are only for reading)
//   /game?home=Giants&away=Browns&score=21-13&league=NFL&hb=e/nfl/500/nyg&ab=e/nfl/500/cle
//   /team?name=Arsenal&league=Premier+League&b=s/abc123

export const SITE_URL = 'https://couchclubtv.com';
export const SHARE_URL = 'https://share.couchclubtv.com';

export type Shared =
  | { kind: 'show' | 'movie'; id: string }
  | { kind: 'game'; home: string; away: string; score?: string; league?: string; homeBadge?: string; awayBadge?: string }
  | { kind: 'team'; name: string; league?: string; badge?: string };

/** What the preview needs to know about a show or film. */
export interface SharedTitle {
  name: string;
  year?: number;
  overview?: string;
  genres?: string[];
  posterPath?: string;
}

const MAX_NAME = 48;

/** A team or league name from the link: plain words only, since anyone can write a link. */
function words(raw: string | null): string | undefined {
  const s = (raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s || Array.from(s).length > MAX_NAME) return undefined;
  if (!/^[\p{L}\p{M}\p{N} .'’&()/-]+$/u.test(s) || /www\.|\.\p{L}{2,}/iu.test(s)) return undefined;
  return s;
}

/** A badge's short form back to its address, on the two sites the badges come from and nowhere else. */
export function badgeUrl(token: string | null): string | undefined {
  const espn = /^e\/((?:[a-z0-9-]+\/)+[a-z0-9-]+)$/i.exec(token ?? '');
  if (espn) return `https://a.espncdn.com/i/teamlogos/${espn[1]}.png`;
  const sdb = /^s\/([a-z0-9]+)$/i.exec(token ?? '');
  return sdb ? `https://r2.thesportsdb.com/images/media/team/badge/${sdb[1]}.png` : undefined;
}

/** Reads the path and query of a shared link. */
export function parseShared(link: string): Shared | null {
  let url: URL;
  try {
    url = new URL(link, SHARE_URL);
  } catch {
    return null;
  }
  const title = /^\/(show|movie)\/(\d{1,9})(?:\/[^/]*)?\/?$/.exec(url.pathname);
  if (title) return { kind: title[1] as 'show' | 'movie', id: title[2] };
  const q = url.searchParams;
  const league = words(q.get('league'));
  if (url.pathname === '/game') {
    const home = words(q.get('home'));
    const away = words(q.get('away'));
    if (!home || !away) return null;
    const score = /^(\d{1,3})-(\d{1,3})$/.exec(q.get('score') ?? '');
    return { kind: 'game', home, away, score: score ? `${score[1]} - ${score[2]}` : undefined, league, homeBadge: badgeUrl(q.get('hb')), awayBadge: badgeUrl(q.get('ab')) };
  }
  if (url.pathname === '/team') {
    const name = words(q.get('name'));
    return name ? { kind: 'team', name, league, badge: badgeUrl(q.get('b')) } : null;
  }
  return null;
}

/** Where tapping the link ends up: the show's own page. Games and teams have none, so they open Couch Club. */
export function destination(shared: Shared, title?: SharedTitle): string {
  if (shared.kind !== 'show' && shared.kind !== 'movie') return `${SITE_URL}/`;
  const q = new URLSearchParams({ kind: shared.kind, id: shared.id });
  if (title?.name) q.set('name', title.name);
  if (title?.year) q.set('year', String(title.year));
  // The site remembers a shared page through sign-in only when it has no bare "*" (M*A*S*H).
  return `${SITE_URL}/title?${q.toString().replace(/\*/g, '%2A')}`;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max / 2 ? cut.lastIndexOf(' ') : undefined).replace(/[\s,.;:]+$/, '')}…`;
}

/** The preview's headline and the line under it. */
export function sharedWords(shared: Shared, title?: SharedTitle): { headline: string; line: string } {
  switch (shared.kind) {
    case 'game':
      return {
        headline: shared.score ? `Full time: ${shared.home} ${shared.score} ${shared.away}` : `${shared.home} v ${shared.away}`,
        line: `${shared.league ? `${shared.league}. ` : ''}Follow your teams with friends on Couch Club.`,
      };
    case 'team':
      return { headline: `${shared.name} on Couch Club`, line: `${shared.league ? `${shared.league}. ` : ''}Follow your teams with friends on Couch Club.` };
    default:
      return {
        headline: title ? `${title.name}${title.year ? ` (${title.year})` : ''} on Couch Club` : 'See it on Couch Club',
        line: title?.overview ? clip(title.overview, 180) : 'See where to watch it, and what your friends think.',
      };
  }
}

/** The page behind a shared link. `link` is the path and query it was opened with. */
export function sharedPage(link: string, shared: Shared, title?: SharedTitle): string {
  const { headline, line } = sharedWords(shared, title);
  const own = new URL(link, SHARE_URL);
  // Without extras other sites tack on (fbclid, utm_...), so every copy counts as the same page.
  const known = new URLSearchParams([...own.searchParams].filter(([k]) => ['home', 'away', 'score', 'league', 'hb', 'ab', 'name', 'b'].includes(k)));
  const path = `${own.pathname}${known.size ? `?${known}` : ''}`;
  const h = escapeHtml(headline);
  const l = escapeHtml(line);
  const url = escapeHtml(`${SHARE_URL}${path}`);
  const image = escapeHtml(`${SHARE_URL}/card.jpg?of=${encodeURIComponent(path)}`);
  const to = escapeHtml(destination(shared, title));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h}</title>
<meta name="description" content="${l}">
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="Couch Club">
<meta property="og:type" content="website">
<meta property="og:title" content="${h}">
<meta property="og:description" content="${l}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${h}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${h}">
<meta name="twitter:description" content="${l}">
<meta name="twitter:image" content="${image}">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#121212;color:#F4F1EC;font:600 18px system-ui,sans-serif;text-align:center}a{color:#FF6B5E}</style>
</head>
<body>
<p>${h}<br><br><a id="go" href="${to}">Open Couch Club</a></p>
<script>location.replace(document.getElementById('go').href)</script>
</body>
</html>
`;
}
