import { NETWORKS, readSocials, readUsername, toSocials, type SocialId } from '../socials';

const read = (id: SocialId, typed: string) => readUsername(NETWORKS.find((n) => n.id === id)!, typed);

test('a username, an @username and a pasted link all give the username', () => {
  for (const typed of ['steve.tv', '@steve.tv', ' https://www.instagram.com/steve.tv/?igsh=abc ', 'instagram.com/steve.tv']) expect(read('instagram', typed)).toBe('steve.tv');
  expect(read('x', 'https://twitter.com/steve_tv')).toBe('steve_tv');
  expect(read('tiktok', 'https://www.tiktok.com/@steve?lang=en')).toBe('steve');
  expect(read('youtube', 'https://youtube.com/@steve-tv')).toBe('steve-tv');
  expect(read('snapchat', 'https://www.snapchat.com/add/steve')).toBe('steve');
  expect(read('facebook', 'https://www.facebook.com/profile.php?id=1000123')).toBe('1000123');
});

test('links to other sites, and to posts, are turned down', () => {
  expect(read('instagram', 'https://evil.example/steve')).toBeUndefined();
  expect(read('instagram', 'https://instagram.com.evil.example/steve')).toBeUndefined();
  expect(read('instagram', 'https://www.instagram.com/p/Cabc123/')).toBeUndefined();
  expect(read('x', 'https://x.com')).toBeUndefined();
  expect(read('youtube', 'https://www.youtube.com/watch?v=abc')).toBeUndefined();
  expect(read('x', 'steve tv')).toBeUndefined();
});

test('empty boxes are left out and wrong ones are named', () => {
  const r = readSocials({ instagram: '@steve', tiktok: '  ', x: 'not a name' });
  expect(r.socials).toEqual({ instagram: 'steve' });
  expect(r.wrong.map((n) => n.name)).toEqual(['X']);
});

test('saved accounts that are malformed are skipped', () => {
  expect(toSocials({ x: 'steve', instagram: 'https://evil.example', myspace: 'steve', tiktok: 4 })).toEqual({ x: 'steve' });
  expect(toSocials(null)).toEqual({});
});
