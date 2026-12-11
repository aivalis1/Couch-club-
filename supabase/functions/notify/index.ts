// Edge Function: email someone when they're added to a group or sent a friend request.
//   POST {kind: "group", groupId, userId} | {kind: "friend", userId}   (signed in)
// The app calls this right after the action. The function checks the database that the
// caller really just did it, and that the person hasn't turned that email off under
// Profile > Notifications, then sends through Resend from hello@couchclubtv.com.
// Messages don't email from here any more: the scheduled message-emails function
// emails only when a message has sat unread for 30 minutes. Older app versions still
// send {kind: "message"}; that's accepted and ignored.
// Needs the RESEND_API_KEY secret; without it, nothing is sent.
// Deploy: supabase functions deploy notify
import { createClient } from 'npm:@supabase/supabase-js@2';

import { bearerToken, corsHeaders, json } from '../_shared/http.ts';
import { friendEmail, groupEmail, isFresh, parseNotifyRequest, wantsEmail } from '../_shared/notify.ts';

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

async function nameOf(userId: string): Promise<string> {
  const { data } = await admin.from('profiles').select('display_name, username').eq('id', userId).maybeSingle();
  return data?.display_name || (data?.username ? `@${data.username}` : 'Someone');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const request = parseNotifyRequest(await req.json().catch(() => null));
  if (!request) return json({ error: 'Unknown request' }, 400);

  const token = bearerToken(req);
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const me = auth.user?.id;
  if (!me) return json({ error: 'Sign in first' }, 401);
  if (request.kind !== 'message' && request.userId === me) return json({ sent: false });

  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return json({ sent: false, reason: 'email not set up' });

  try {
    let email: { subject: string; html: string };
    let userId: string;
    if (request.kind === 'message') {
      return json({ sent: false, reason: 'messages email only after 30 minutes unread' });
    } else if (request.kind === 'group') {
      // The caller is in the group, and the person was added in the last few minutes.
      const { data: rows } = await admin
        .from('group_members')
        .select('user_id, joined_at')
        .eq('group_id', request.groupId)
        .in('user_id', [me, request.userId]);
      const mine = rows?.find((r) => r.user_id === me);
      const theirs = rows?.find((r) => r.user_id === request.userId);
      if (!mine || !theirs || !isFresh(theirs.joined_at)) return json({ sent: false });
      const { data: group } = await admin.from('groups').select('name').eq('id', request.groupId).single();
      email = groupEmail(await nameOf(me), group?.name ?? 'a group', request.groupId);
      userId = request.userId;
    } else {
      // A pending request from the caller to them, made in the last few minutes.
      const { data: row } = await admin
        .from('friendships')
        .select('created_at, status')
        .eq('requester_id', me)
        .eq('addressee_id', request.userId)
        .maybeSingle();
      if (!row || row.status !== 'pending' || !isFresh(row.created_at)) return json({ sent: false });
      email = friendEmail(await nameOf(me));
      userId = request.userId;
    }

    const { data: settings } = await admin.from('notification_settings').select('*').eq('user_id', userId).maybeSingle();
    if (!wantsEmail(settings, request.kind === 'group' ? 'groups' : 'friend_requests')) return json({ sent: false, reason: 'they turned this email off' });

    const { data: target } = await admin.auth.admin.getUserById(userId);
    const to = target.user?.email;
    if (!to) return json({ sent: false });

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Couch Club <hello@couchclubtv.com>', to: [to], subject: email.subject, html: email.html }),
    });
    if (!res.ok) return json({ sent: false, reason: `email service said ${res.status}` }, 502);
    return json({ sent: true });
  } catch (err) {
    return json({ error: String(err) }, 500);
  }
});
