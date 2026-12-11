-- Runs the message-emails Edge Function every 5 minutes, so friends' messages
-- that sit unread for 30 minutes get one email. Run once in the SQL editor,
-- after deploying the function with --no-verify-jwt. Replace <project-ref>
-- with your project's ref (the part before .supabase.co).
-- Kept out of migrations because it names the project's own URL.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('message-emails') where exists (select 1 from cron.job where jobname = 'message-emails');
select cron.schedule(
  'message-emails',
  '*/5 * * * *',
  $$ select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/message-emails',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);
