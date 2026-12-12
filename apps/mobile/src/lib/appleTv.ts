import { useQuery } from '@tanstack/react-query';

/**
 * Finds a show's page in Apple's TV app, so the TV can open it there: Apple's
 * TV app plays it in Prime Video, Max, Hulu and the rest (not Netflix), which
 * those apps don't let us do directly.
 *
 * This uses the same public catalog search as tv.apple.com. Apple doesn't
 * offer it to other apps officially, so anything unexpected returns nothing
 * and Watch falls back to opening the service's app.
 */
const SEARCH = 'https://uts-api.itunes.apple.com/uts/v3/search';
const PARAMS = 'caller=web&locale=en-US&pfm=web&sf=143441&v=68&utscf=OjAAAAAAAAA~&utsk=6e3013c6d6fae3c2%3A%3A%3A%3A%3A%3A235656c069bb0efb';

interface Found {
  title: string;
  url: string;
  kind?: 'movie' | 'show';
  year?: number;
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Every item in the reply that has a title and a tv.apple.com link, wherever the reply keeps it. */
function collect(node: unknown, out: Found[]) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const n of node) collect(n, out);
    return;
  }
  const o = node as Record<string, unknown>;
  if (typeof o.title === 'string' && typeof o.url === 'string' && /^https:\/\/tv\.apple\.com\//.test(o.url)) {
    const type = String(o.type ?? '').toLowerCase();
    const kind = type === 'movie' || /\/movie\//.test(o.url) ? 'movie' : type === 'show' || /\/show\//.test(o.url) ? 'show' : undefined;
    const date = typeof o.releaseDate === 'number' ? new Date(o.releaseDate) : typeof o.releaseDate === 'string' ? new Date(o.releaseDate) : undefined;
    out.push({ title: o.title, url: o.url, kind, year: date && !isNaN(date.getTime()) ? date.getUTCFullYear() : undefined });
  }
  for (const v of Object.values(o)) collect(v, out);
}

/** The best match: same name and kind, and for films the closest year. */
export function pickAppleTvPage(found: Found[], name: string, kind: 'movie' | 'show', year?: number): string | undefined {
  const want = squash(name);
  const same = found.filter((f) => squash(f.title) === want && (!f.kind || f.kind === kind));
  if (!same.length) return undefined;
  if (year) {
    const near = same.filter((f) => !f.year || Math.abs(f.year - year) <= 1);
    if (near.length) return near[0].url;
    if (kind === 'movie') return undefined;
  }
  return same[0].url;
}

export async function findAppleTvPage(name: string, kind: 'movie' | 'show', year?: number): Promise<string | null> {
  try {
    const res = await fetch(`${SEARCH}?${PARAMS}&q=${encodeURIComponent(name)}`);
    if (!res.ok) return null;
    const found: Found[] = [];
    collect(await res.json(), found);
    return pickAppleTvPage(found, name, kind, year) ?? null;
  } catch {
    return null;
  }
}

/** The show's Apple TV app page, looked up only when `enabled` (on a TV). */
export function useAppleTvPage(name: string, kind: 'movie' | 'show', year: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['apple-tv-page', kind, name, year],
    queryFn: () => findAppleTvPage(name, kind, year),
    enabled: enabled && !!name,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
  });
}
