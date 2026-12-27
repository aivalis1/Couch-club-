const http = require('http');
const U = '00000000-0000-4000-8000-000000000001', F = '00000000-0000-4000-8000-000000000002';
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const profs = [{ id: U, display_name: 'Alex', username: 'alex', avatar_url: null }, { id: F, display_name: 'Sam', username: 'sam', avatar_url: null }];
const names = ['Movie night', 'Family', 'Book club', 'Neighbors', 'Work'];
const t = { groups: names.map((name, i) => ({ id: 'g' + (i + 1), name, owner_id: U, group_members: [{ user_id: U }, { user_id: F }] })),
  profiles: profs,
  group_messages: Array.from({ length: 40 }, (_, i) => ({ id: 'm' + i, group_id: 'g1', sender_id: i % 2 ? F : U, body: 'Group message number ' + (40 - i), created_at: ago(i), titles: null, posts: null, group_message_reactions: [] })),
  friendships: [{ requester_id: U, addressee_id: F, status: 'accepted', created_at: ago(99) }],
  posts: Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, author_id: F, topic: 'shows', watching: true, recommend: true, headline: 'Post number ' + (i + 1), body: 'Sample post', visibility: 'friends', created_at: ago(i), titles: { id: 't' + i, kind: 'movie', name: 'Film ' + (i + 1), year: 2020, poster_path: null, backdrop_path: null, external_ids: [{ provider: 'tmdb', external_id: String(i + 1) }] }, post_likes: [], post_comments: [], game: null, team: null })),
  direct_messages: Array.from({ length: 20 }, (_, i) => ({ id: 'd' + i, sender_id: i % 2 ? U : F, recipient_id: i % 2 ? F : U, body: 'Hello number ' + (20 - i), post_id: null, read_at: ago(0), created_at: ago(i), titles: null, posts: null })) };
http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname, n = p.split('/').pop();
  for (const [k, v] of [['access-control-allow-origin', '*'], ['access-control-allow-headers', '*'], ['access-control-allow-methods', '*']]) r.setHeader(k, v);
  if (q.method === 'OPTIONS') return r.end();
  if (p.startsWith('/functions/')) { r.statusCode = 500; return r.end('{}'); }
  if (n === 'setcmd') { require('fs').writeFileSync('/tmp/cmd', Date.now() + '|go|' + decodeURIComponent(q.url.split('?')[1])); return r.end('ok'); }
  if (n === 'cmd') { let c = ''; try { c = require('fs').readFileSync('/tmp/cmd', 'utf8'); } catch {} return r.end(c); }
  if (n === 'log') { console.log('APP', decodeURIComponent(q.url.split('?')[1])); return r.end('ok'); }
  let d = t[n] ?? [];
  if (n === 'group_messages' && q.url.includes('eq.g2')) d = d.slice(0, 2);
  if (n === 'my_unread_groups') d = [{ group_id: 'g1', unread: 2 }];
  if (p.startsWith('/auth/')) d = { id: U, aud: 'authenticated', email: 'a@example.com' };
  if ((q.headers.accept || '').includes('vnd.pgrst.object')) d = Array.isArray(d) ? d[0] ?? null : d;
  if (/groups|group_m/.test(p)) console.log(q.method, q.url.slice(0, 80));
  r.writeHead(200, { 'content-type': 'application/json', 'content-range': '0-0/1' });
  r.end(q.method === 'HEAD' ? undefined : JSON.stringify(d));
}).listen(9999);
