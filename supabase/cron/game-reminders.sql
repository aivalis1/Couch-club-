-- Runs the game-reminders Edge Function every minute, so a "Remind me" on a game
-- goes out on time. Run once in the SQL editor, after deploying the function with
-- --no-verify-jwt. Replace <project-ref> with your project's ref (the part before
-- .supabase.co). Kept out of migrations because it names the project's own URL.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('game-reminders') where exists (select 1 from cron.job where jobname = 'game-reminders');
select cron.schedule(
  'game-reminders',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/game-reminders',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);
