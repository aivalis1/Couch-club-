// Draws the 1200x630 picture that a shared link shows on Facebook, X, WhatsApp and the
// like, and the tall 720x1280 one that the app posts to Instagram, Facebook and TikTok.
import { Buffer } from 'node:buffer';

import { initWasm, Resvg } from 'npm:@resvg/resvg-wasm@2.6.2';
import jpeg from 'npm:jpeg-js@0.4.4';
import satori from 'npm:satori@0.67.1';

import type { Shared, SharedTitle } from '../_shared/shareLinks.ts';
import { ARCHIVO_TTF, NOTO_TTF, WORDMARK_PNG } from './assets.ts';

await initWasm(await Deno.readFile(new URL('index_bg.wasm', import.meta.resolve('npm:@resvg/resvg-wasm@2.6.2'))));

const fonts = [
  { name: 'Archivo', data: Buffer.from(ARCHIVO_TTF, 'base64'), weight: 800 as const, style: 'normal' as const },
  // Letters Archivo doesn't have, such as Greek, come from here.
  { name: 'Noto Sans', data: Buffer.from(NOTO_TTF, 'base64'), weight: 700 as const, style: 'normal' as const },
];

const WIDE = { width: 1200, height: 630 };
// The smallest size Instagram takes for a story. Bigger ones take too long to draw here.
const TALL = { width: 720, height: 1280 };
const color = { background: '#121212', raised: '#2A2725', text: '#F4F1EC', muted: '#A9A39C', accent: '#FF6B5E', ink: '#14161C' };

type Node = { type: string; props: Record<string, unknown> };
const box = (style: Record<string, unknown>, ...children: (Node | string | undefined)[]): Node => ({
  type: 'div',
  props: { style: { display: 'flex', boxSizing: 'border-box', ...style }, children: children.filter((c) => c !== undefined && c !== '') },
});
const img = (src: string, width: number, height: number, style: Record<string, unknown> = {}): Node => ({ type: 'img', props: { src, width, height, style } });

/** A picture ready to draw, or nothing when it can't be had: the card is still worth showing without it. */
async function picture(url: string | undefined, fetchFn: typeof fetch): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(4000) });
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!res.ok || bytes.length > 3_000_000) return undefined;
    // Go by what the file is, not what the server calls it; only these two can be drawn.
    const type = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpeg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : undefined;
    return type && `data:image/${type};base64,${Buffer.from(bytes).toString('base64')}`;
  } catch {
    return undefined;
  }
}

const wordmark = (width: number) => img(`data:image/png;base64,${WORDMARK_PNG}`, width, Math.round((width * 99) / 560));
const clamp = (lines: number) => ({ display: 'block', lineClamp: lines });
const button = (label: string) =>
  box({ backgroundColor: color.accent, color: color.ink, borderRadius: 999, padding: '16px 32px', fontSize: 30, alignSelf: 'flex-start' }, label);
const nameSize = (name: string) => (name.length > 44 ? 50 : name.length > 22 ? 62 : 78);

function titleCard(shared: { kind: 'show' | 'movie' }, title: SharedTitle | undefined, poster?: string): Node {
  const name = title?.name ?? 'See it on Couch Club';
  const meta = title ? [title.year, shared.kind === 'movie' ? 'Film' : 'Series', ...(title.genres ?? []).slice(0, 2)].filter(Boolean).join(' • ') : '';
  return box(
    { width: '100%', height: '100%' },
    poster ? img(poster, 420, 630, { objectFit: 'cover' }) : undefined,
    box(
      { flex: 1, flexDirection: 'column', justifyContent: 'space-between', padding: '56px 56px 52px' },
      wordmark(380),
      box(
        { flexDirection: 'column' },
        box({ ...clamp(3), fontSize: nameSize(name), lineHeight: 1.08 }, name),
        meta ? box({ ...clamp(2), fontSize: 30, color: color.muted, marginTop: 20 }, meta) : undefined,
      ),
      button('See where to watch'),
    ),
  );
}

function side(name: string, badge?: string, width = 380): Node {
  return box(
    { width, flexDirection: 'column', alignItems: 'center' },
    badge ? img(badge, 190, 190, { objectFit: 'contain' }) : box({ width: 190, height: 190, borderRadius: 95, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center', fontSize: 90 }, Array.from(name)[0].toUpperCase()),
    box({ ...clamp(2), width, textAlign: 'center', fontSize: name.length > 20 ? 34 : 42, lineHeight: 1.15, marginTop: 24 }, name),
  );
}

function gameCard(game: Extract<Shared, { kind: 'game' }>, home?: string, away?: string): Node {
  return box(
    { width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: '48px 40px 52px' },
    wordmark(380),
    box(
      { width: '100%', justifyContent: 'space-between', alignItems: 'flex-start' },
      side(game.home, home),
      box(
        { width: 340, height: 190, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' },
        game.score ? box({ fontSize: 26, color: color.accent, marginBottom: 8 }, 'FULL TIME') : undefined,
        box({ fontSize: game.score && game.score.length > 7 ? 68 : 88, lineHeight: 1 }, game.score ?? 'v'),
      ),
      side(game.away, away),
    ),
    box({ fontSize: 30, color: color.muted }, [game.league, 'Follow your teams on Couch Club'].filter(Boolean).join(' • ')),
  );
}

function teamCard(team: Extract<Shared, { kind: 'team' }>, badge?: string): Node {
  return box(
    { width: '100%', height: '100%', alignItems: 'center', padding: '0 64px' },
    badge ? img(badge, 380, 380, { objectFit: 'contain', marginRight: 64 }) : undefined,
    box(
      { flex: 1, height: 520, flexDirection: 'column', justifyContent: 'space-between' },
      wordmark(380),
      box(
        { flexDirection: 'column' },
        box({ ...clamp(3), fontSize: nameSize(team.name), lineHeight: 1.08 }, team.name),
        team.league ? box({ fontSize: 30, color: color.muted, marginTop: 20 }, team.league) : undefined,
      ),
      button('Follow your teams'),
    ),
  );
}

/**
 * The tall one. Nothing sits in the top 165 or bottom 225 pixels, which Instagram
 * and TikTok cover with their own buttons.
 */
function tall(...inside: (Node | undefined)[]): Node {
  return box(
    { width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: '165px 48px 225px' },
    box({ flex: 1, width: '100%', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }, ...inside),
    wordmark(300),
    box({ fontSize: 22, color: color.muted, marginTop: 14 }, 'couchclubtv.com'),
  );
}

const centered = (text: string, fontSize: number, style: Record<string, unknown> = {}, lines = 2) =>
  box({ ...clamp(lines), width: '100%', textAlign: 'center', fontSize, lineHeight: 1.12, ...style }, text);

function tallTitle(shared: { kind: 'show' | 'movie' }, title: SharedTitle | undefined, poster?: string): Node {
  const name = title?.name ?? 'See it on Couch Club';
  const meta = title ? [title.year, shared.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' • ') : '';
  return tall(
    poster ? img(poster, 400, 600, { objectFit: 'cover', borderRadius: 28 }) : undefined,
    centered(name, name.length > 30 ? 38 : name.length > 18 ? 46 : 56, { marginTop: 32 }),
    meta ? centered(meta, 26, { color: color.muted, marginTop: 10 }, 1) : undefined,
  );
}

function tallGame(game: Extract<Shared, { kind: 'game' }>, home?: string, away?: string): Node {
  return tall(
    game.league ? centered(game.league, 28, { color: color.muted, marginBottom: 40 }, 1) : undefined,
    box({ width: '100%', justifyContent: 'space-between' }, side(game.home, home, 300), side(game.away, away, 300)),
    game.score ? centered('FULL TIME', 26, { color: color.accent, marginTop: 48 }, 1) : undefined,
    centered(game.score ?? 'v', 96, { marginTop: game.score ? 4 : 40 }, 1),
  );
}

function tallTeam(team: Extract<Shared, { kind: 'team' }>, badge?: string): Node {
  return tall(
    badge ? img(badge, 380, 380, { objectFit: 'contain' }) : undefined,
    centered(team.name, team.name.length > 18 ? 48 : 60, { marginTop: 40 }),
    team.league ? centered(team.league, 28, { color: color.muted, marginTop: 12 }, 1) : undefined,
  );
}

export async function drawCard(shared: Shared, title?: SharedTitle, shape: 'wide' | 'tall' = 'wide', fetchFn: typeof fetch = fetch): Promise<Uint8Array> {
  const isTall = shape === 'tall';
  const { width, height } = isTall ? TALL : WIDE;
  let inside: Node;
  if (shared.kind === 'game') {
    const [home, away] = await Promise.all([picture(shared.homeBadge, fetchFn), picture(shared.awayBadge, fetchFn)]);
    inside = (isTall ? tallGame : gameCard)(shared, home, away);
  } else if (shared.kind === 'team') {
    inside = (isTall ? tallTeam : teamCard)(shared, await picture(shared.badge, fetchFn));
  } else {
    inside = (isTall ? tallTitle : titleCard)(shared, title, await picture(title?.posterPath && `https://image.tmdb.org/t/p/w500${title.posterPath}`, fetchFn));
  }
  const card = box({ width, height, backgroundImage: `linear-gradient(135deg, #3A2E28, #1A1716 55%, ${color.background})`, color: color.text, fontFamily: 'Archivo, Noto Sans' }, inside);
  const svg = await satori(card as Parameters<typeof satori>[0], { width, height, fonts });
  const image = new Resvg(svg).render();
  // JPEG, because WhatsApp skips large pictures and a poster as PNG is one.
  return jpeg.encode({ data: image.pixels, width: image.width, height: image.height }, 86).data;
}
