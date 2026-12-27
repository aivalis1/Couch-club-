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
