// Edge Function: email people about friends' messages and group chat messages
// they haven't read, and about new comments on their posts.
//   POST {}   (called every 5 minutes by a pg_cron job; see supabase/cron/message-emails.sql)
// A conversation emails once its oldest unread message is 30 minutes old, and then
// not again until the person opens it. Reading or replying in time means no email,
// and people can turn message emails off under Profile > Notifications. The picking
// and the "already emailed" bookkeeping happen in claim_message_emails(), in one
// step, so calling this twice, or by anyone, never sends an email twice. Group
// chats work the same way (claim_group_emails()), and new comments on a post
// email its author a couple of minutes later, one email per post
// (claim_comment_emails()).
// Needs the RESEND_API_KEY secret; without it, nothing is sent (and nothing claimed).
// Deploy: supabase functions deploy message-emails --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';

import { corsHeaders, json } from '../_shared/http.ts';
import { commentEmail, groupMessageEmail, messageEmail } from '../_shared/notify.ts';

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

interface GroupDue {
  user_id: string;
  group_id: string;
  group_name: string | null;
  unread: number;
  last_sender_id: string | null;
  last_body: string | null;
  last_title: string | null;
}

async function send(apiKey: string, userId: string, email: { subject: string; html: string }): Promise<boolean> {
  const { data: target } = await admin.auth.admin.getUserById(userId);
  const to = target.user?.email;
  if (!to) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Couch Club <hello@couchclubtv.com>', to: [to], subject: email.subject, html: email.html }),
  });
  if (!res.ok) console.error(`email to ${userId} not sent: ${res.status} ${await res.text().catch(() => '')}`);
  return res.ok;
}

interface CommentDue {
  owner_id: string;
  post_id: string;
  post_label: string | null;
  comments: number;
  last_author_id: string | null;
  last_body: string | null;
}

interface Due {
  recipient_id: string;
  sender_id: string;
  unread: number;
  last_body: string | null;
  last_title: string | null;
}

async function nameOf(userId: string): Promise<string> {
  const { data } = await admin.from('profiles').select('display_name, username').eq('id', userId).maybeSingle();
  return data?.display_name || (data?.username ? `@${data.username}` : 'Someone');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return json({ sent: 0, reason: 'email not set up' });

  const { data, error } = await admin.rpc('claim_message_emails');
  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  for (const due of (data ?? []) as Due[]) {
    try {
      const email = messageEmail(await nameOf(due.sender_id), due.sender_id, due.last_title, due.last_body, due.unread);
      if (await send(apiKey, due.recipient_id, email)) sent++;
    } catch (err) {
      // One bad address shouldn't stop the rest.
      console.error(`message email not sent: ${err}`);
    }
  }

  const groups = await admin.rpc('claim_group_emails');
  if (groups.error) console.error(`group emails: ${groups.error.message}`);
  let groupSent = 0;
  for (const due of (groups.data ?? []) as GroupDue[]) {
    try {
      const from = due.last_sender_id ? await nameOf(due.last_sender_id) : 'Someone';
      const email = groupMessageEmail(due.group_name ?? 'your group', due.group_id, from, due.last_title, due.last_body, due.unread);
      if (await send(apiKey, due.user_id, email)) groupSent++;
    } catch (err) {
      console.error(`group email not sent: ${err}`);
    }
  }

  const comments = await admin.rpc('claim_comment_emails');
  if (comments.error) console.error(`comment emails: ${comments.error.message}`);
  let commentSent = 0;
  for (const due of (comments.data ?? []) as CommentDue[]) {
    try {
      const from = due.last_author_id ? await nameOf(due.last_author_id) : 'Someone';
      const email = commentEmail(from, due.post_id, due.post_label, due.last_body, due.comments);
      if (await send(apiKey, due.owner_id, email)) commentSent++;
    } catch (err) {
      console.error(`comment email not sent: ${err}`);
    }
  }
  return json({ sent, groupSent, commentSent });
});
