// Cloudflare Worker on share.couchclubtv.com: hands out the shared links' pages
// and pictures, which the share-card Edge Function makes. It holds no secrets.
// If the function is down, people still reach Couch Club, only without the preview.
const FUNCTION = 'https://slegoyrcqcrnvrvtpdhd.supabase.co/functions/v1/share-card';
const SITE = 'https://couchclubtv.com';

export function fallback(url) {
  const title = /^\/(show|movie)\/(\d{1,9})(\/|$)/.exec(url.pathname);
  return title ? `${SITE}/title?kind=${title[1]}&id=${title[2]}` : `${SITE}/`;
}

async function answer(url) {
  const picture = url.pathname === '/card.jpg';
  if (!picture && !/^\/((show|movie)\/\d|game$|team$)/.test(url.pathname)) return null;
  const ask = new URL(FUNCTION);
  ask.searchParams.set(picture ? 'card' : 'page', picture ? (url.searchParams.get('of') ?? '') : url.pathname + url.search);
  const res = await fetch(ask, { signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!res?.ok) return null;
  return new Response(res.body, {
    headers: {
      'Content-Type': picture ? 'image/jpeg' : 'text/html; charset=utf-8',
      'Cache-Control': `public, max-age=${picture ? 86400 : 3600}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  async fetch(request, _env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Use GET', { status: 405 });
    const url = new URL(request.url);
    const key = new Request(url.toString());
    const kept = await caches.default.match(key);
    if (kept) return kept;
    const made = await answer(url);
    if (!made) return Response.redirect(url.pathname === '/card.jpg' ? `${SITE}/og-image.png` : fallback(url), 302);
    ctx.waitUntil(caches.default.put(key, made.clone()));
    return made;
  },
};
