// Edge Function: delete your Couch Club account (App Store guideline 5.1.1(v)).
//   Phone/web: POST {} while signed in -> {ok: true}
// Deletes the sign-in itself. Everything else (profile, rows, posts, comments,
// likes, friendships, group chat, blocks, reports you filed) goes with it,
// because every table points at the profile with "on delete cascade". Profile
// photos live in storage, so those are removed first.
// Deploy: supabase functions deploy delete-account
import { createClient } from 'npm:@supabase/supabase-js@2';

import { bearerToken, corsHeaders, json } from '../_shared/http.ts';

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const key = (JSON.parse(keys) as Record<string, string>)['default'];
      if (key) return key;
    } catch {
      // Fall through to the legacy key.
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const token = bearerToken(req);
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const user = auth.user;
  if (!user) return json({ error: 'Sign in first' }, 401);

  try {
    // Profile photos: avatars/<user id>/...
    const avatars = admin.storage.from('avatars');
    const { data: files } = await avatars.list(user.id, { limit: 1000 });
    if (files?.length) await avatars.remove(files.map((f) => `${user.id}/${f.name}`));

    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw new Error(error.message);
    return json({ ok: true });
  } catch (err) {
    console.error('delete-account', err);
    return json({ error: "Couldn't delete your account. Please try again." }, 500);
  }
});
