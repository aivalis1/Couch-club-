// Edge Function: sign in on a TV with your phone.
//   TV:    POST {action: "start"}                 -> {code, secret}
//   Phone: POST {action: "approve", code}         (signed in)  -> {ok: true}
//   TV:    POST {action: "poll", code, secret}    -> {status: "waiting"} or {status: "approved", tokenHash}
// The TV then calls supabase.auth.verifyOtp({token_hash, type: "magiclink"}) to sign in.
// Deploy: supabase functions deploy tv-link
import { createClient } from 'npm:@supabase/supabase-js@2';

import { bearerToken, corsHeaders, json } from '../_shared/http.ts';
import { makeCode, parseTvLinkRequest, sha256Hex } from '../_shared/tvlink.ts';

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

const randomHex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const request = parseTvLinkRequest(await req.json().catch(() => null));
  if (!request) return json({ error: 'Unknown request' }, 400);

  try {
    if (request.action === 'start') {
      // Clear out old codes as we go.
      await admin.from('tv_links').delete().lt('expires_at', new Date().toISOString());
      const secret = randomHex(32);
      const code = makeCode(crypto.getRandomValues(new Uint8Array(8)));
      const { error } = await admin.from('tv_links').insert({ code, secret_hash: await sha256Hex(secret) });
      if (error) throw new Error(error.message);
      return json({ code, secret, expiresInSeconds: 600 });
    }

    if (request.action === 'approve') {
      const token = bearerToken(req);
      const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
      if (!auth.user) return json({ error: 'Sign in on your phone first' }, 401);
      const { data, error } = await admin
        .from('tv_links')
        .update({ user_id: auth.user.id, approved_at: new Date().toISOString() })
        .eq('code', request.code)
        .is('user_id', null)
        .gt('expires_at', new Date().toISOString())
        .select('code');
      if (error) throw new Error(error.message);
      if (!data?.length) return json({ error: 'That code has expired. Get a new one on the TV.' }, 404);
      return json({ ok: true });
    }

    // poll
    const { data: link, error } = await admin.from('tv_links').select('secret_hash, user_id, expires_at').eq('code', request.code).maybeSingle();
    if (error) throw new Error(error.message);
    if (!link || link.secret_hash !== (await sha256Hex(request.secret))) return json({ status: 'expired' });
    if (new Date(link.expires_at).getTime() < Date.now()) return json({ status: 'expired' });
    if (!link.user_id) return json({ status: 'waiting' });

    // Approved: one sign-in for the TV, then the code is gone.
    await admin.from('tv_links').delete().eq('code', request.code);
    const { data: user, error: userError } = await admin.auth.admin.getUserById(link.user_id);
    if (userError || !user.user?.email) throw new Error(userError?.message ?? 'That account has no email to sign in with');
    const { data: magic, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.user.email });
    if (linkError) throw new Error(linkError.message);
    return json({ status: 'approved', tokenHash: magic.properties.hashed_token });
  } catch (err) {
    console.error('tv-link failed', err instanceof Error ? err.message : err);
    return json({ error: 'TV sign-in is unavailable right now' }, 500);
  }
});
