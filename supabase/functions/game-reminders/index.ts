// Edge Function: send the game reminders that are due.
//   POST {}   (called every minute by a pg_cron job; see supabase/cron/game-reminders.sql)
// People tap Remind me on a game that hasn't started, and pick 15 minutes before
// (the default), an hour before, or kick-off. claim_game_reminders() picks the due
// ones and marks them sent in one step, so calling this twice, or by anyone, never
// sends a reminder twice. Each goes to the person's iPhones as a notification that
// opens the game's page; someone with no iPhone notifications gets an email instead
// (needs the RESEND_API_KEY secret).
// Deploy: supabase functions deploy game-reminders --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2';

import { corsHeaders, json } from '../_shared/http.ts';
import { reminderEmail, reminderPushes, type DueReminder } from '../_shared/gameReminders.ts';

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

  const { data, error } = await admin.rpc('claim_game_reminders');
  if (error) return json({ error: error.message }, 500);
  const due = (data ?? []) as DueReminder[];

  // Phones: Expo takes up to 100 notifications a request.
  const pushes = due.flatMap((d) => reminderPushes(d));
  let pushed = 0;
  for (let i = 0; i < pushes.length; i += 100) {
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(pushes.slice(i, i + 100)),
      });
      if (res.ok) pushed += Math.min(100, pushes.length - i);
    } catch {
      // A failed batch shouldn't stop the emails.
    }
  }

  // No iPhone with notifications: an email.
  let emailed = 0;
  const apiKey = Deno.env.get('RESEND_API_KEY');
  for (const d of due.filter((x) => !x.tokens?.length)) {
    if (!apiKey) break;
    try {
      const { data: target } = await admin.auth.admin.getUserById(d.user_id);
      const to = target.user?.email;
      if (!to) continue;
      const email = reminderEmail(d);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: 'Couch Club <hello@couchclubtv.com>', to: [to], subject: email.subject, html: email.html }),
      });
      if (res.ok) emailed++;
    } catch {
      // One bad address shouldn't stop the rest.
    }
  }

  // Tidy up reminders for games long over, now and then.
  if (new Date().getUTCMinutes() === 0) await admin.rpc('prune_game_reminders');

  return json({ due: due.length, pushed, emailed });
});
