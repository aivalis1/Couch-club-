// Edge Function: email people about friends' messages they haven't read.
//   POST {}   (called every 5 minutes by a pg_cron job; see supabase/cron/message-emails.sql)
// A conversation emails once its oldest unread message is 30 minutes old, and then
// not again until the person opens it. Reading or replying in time means no email,
// and people can turn message emails off under Profile > Notifications. The picking
// and the "already emailed" bookkeeping happen in claim_message_emails(), in one
// step, so calling this twice, or by anyone, never sends an email twice.
// Needs the RESEND_API_KEY secret; without it, nothing is sent (and nothing claimed).
// Deploy: supabase functions deploy message-emails --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';

import { corsHeaders, json } from '../_shared/http.ts';
import { messageEmail } from '../_shared/notify.ts';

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
      const { data: target } = await admin.auth.admin.getUserById(due.recipient_id);
      const to = target.user?.email;
      if (!to) continue;
      const email = messageEmail(await nameOf(due.sender_id), due.sender_id, due.last_title, due.last_body, due.unread);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: 'Couch Club <hello@couchclubtv.com>', to: [to], subject: email.subject, html: email.html }),
      });
      if (res.ok) sent++;
    } catch {
      // One bad address shouldn't stop the rest.
    }
  }
  return json({ sent });
});
