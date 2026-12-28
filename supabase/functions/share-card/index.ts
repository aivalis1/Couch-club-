// Edge Function: the page and picture behind a shared link (see _shared/shareLinks.ts).
// GET ?page=/show/81723/the-gilded-age -> the page's HTML
// GET ?card=/show/81723/the-gilded-age -> its preview picture (JPEG)
//     &shape=tall                       -> the tall one, for stories. The app asks for this one here directly.
// Supabase won't serve HTML from its own address, so share-links/worker.js on
// Cloudflare puts this on share.couchclubtv.com.
// Deploy: supabase functions deploy share-card --no-verify-jwt   (Facebook and the rest aren't signed in)
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { ProviderError } from '../_shared/providers/types.ts';
import { parseShared, sharedPage, type SharedTitle } from '../_shared/shareLinks.ts';
import { drawCard } from './card.ts';

const plain = (text: string, status: number) => new Response(text, { status, headers: { 'Content-Type': 'text/plain' } });

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return plain('Use GET', 405);
  const q = new URL(req.url).searchParams;
  const card = q.get('card');
  const link = card ?? q.get('page') ?? '';
  const shared = link.length <= 600 ? parseShared(link) : null;
  if (!shared) return plain('Not a shared link', 404);
  try {
    let title: SharedTitle | undefined;
    if (shared.kind === 'show' || shared.kind === 'movie') {
      title = await new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '').getTitle(shared.kind, shared.id);
    }
    if (card === null) return new Response(sharedPage(link, shared, title), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
    return new Response(await drawCard(shared, title, q.get('shape') === 'tall' ? 'tall' : 'wide'), { headers: { 'Content-Type': 'image/jpeg', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=86400' } });
  } catch (err) {
    const notFound = err instanceof ProviderError && err.status === 404;
    console.error('share-card failed', err instanceof Error ? err.message : err);
    return plain(notFound ? 'That title was not found' : 'Unavailable right now', notFound ? 404 : 502);
  }
});
