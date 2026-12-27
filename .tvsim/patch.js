// Signs the app in as a made-up person, using the made-up server in mock.js.
const fs = require('fs');
const U = '00000000-0000-4000-8000-000000000001';
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 864000;
const user = { id: U, aud: 'authenticated', role: 'authenticated', email: 'a@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const session = { access_token: `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub: U, exp, role: 'authenticated' })}.eA`, refresh_token: 'r', token_type: 'bearer', expires_in: 864000, expires_at: exp, user };
const f = 'apps/mobile/src/lib/supabase.ts';
let s = fs.readFileSync(f, 'utf8');
s = s.replace("import AsyncStorage from '@react-native-async-storage/async-storage';",
  `const AsyncStorage = { getItem: async (k: string) => (k.endsWith('-auth-token') ? ${JSON.stringify(JSON.stringify(session))} : null), setItem: async (_k: string, _v: string) => {}, removeItem: async (_k: string) => {} };`);
if (!s.includes('eA')) throw new Error('not patched');
fs.writeFileSync(f, s);

// Lets run.sh drive the app through the made-up server, and logs list sizes there.
const edit = (file, from, to) => {
  const t = fs.readFileSync(file, 'utf8');
  if (!t.includes(from)) throw new Error('not found in ' + file + ': ' + from);
  fs.writeFileSync(file, t.replace(from, to));
};
edit('apps/mobile/src/app/_layout.tsx', '// Reload data when the app comes back to the front.', `
let simLast = '';
(globalThis as any).simLog = (m: string) => { void fetch('http://localhost:9999/log?' + encodeURIComponent(m)).catch(() => {}); };
setInterval(async () => {
  try {
    const c = (await (await fetch('http://localhost:9999/cmd')).text()).trim();
    if (c === simLast) return;
    simLast = c;
    const [, kind, arg] = c.split('|');
    if (kind === 'go') router.navigate(arg as never);
    if (kind === 'back') router.back();
    if (kind === 'seg') (globalThis as any).simSeg?.(arg);
  } catch {}
}, 700);
// Reload data when the app comes back to the front.`);
edit('apps/mobile/src/app/(tabs)/index.tsx', "useState<Segment>('feed');", "useState<Segment>('feed');\n  (globalThis as any).simSeg = setSegment;");
