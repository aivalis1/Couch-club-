-- "Remind me" on games that haven't started yet.
--
-- On a game's page (phone, website or TV) someone picks when to be reminded:
-- 15 minutes before (the default), an hour before, or at kick-off. A scheduled
-- job (the game-reminders Edge Function, every minute) claims the reminders
-- that are due and sends a phone notification to each of the person's iPhones,
-- or, if they have no iPhone with notifications on, an email. Tapping either
-- opens the game's page, with where to watch it.
--
-- A reminder is kept with a copy of the game, so the notification can say who
-- is playing and open the page without asking the sports feed again.
--
-- Needs the push-notifications migration (20261216000002) first.
-- Safe to run more than once.

create table if not exists public.game_reminders (
  user_id uuid not null references public.profiles (id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 120),
  starts_at timestamptz not null,
  minutes_before int not null default 15 check (minutes_before in (0, 15, 60)),
  game jsonb not null check (jsonb_typeof(game) = 'object' and octet_length(game::text) <= 4000),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
create index if not exists game_reminders_due_idx on public.game_reminders (starts_at) where sent_at is null;

alter table public.game_reminders enable row level security;

drop policy if exists "own game reminders" on public.game_reminders;
create policy "own game reminders" on public.game_reminders for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.game_reminders from public, anon, authenticated;
grant select, delete on public.game_reminders to authenticated;
-- The app never marks its own reminders sent: only the server sets sent_at.
grant insert (user_id, game_id, starts_at, minutes_before, game) on public.game_reminders to authenticated;
grant update (user_id, game_id, starts_at, minutes_before, game) on public.game_reminders to authenticated;

-- Changing the time, or the game moving, means the reminder goes again.
create or replace function public.reset_game_reminder()
returns trigger
language plpgsql
as $$
begin
  if new.starts_at is distinct from old.starts_at or new.minutes_before is distinct from old.minutes_before then
    new.sent_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists reset_game_reminder on public.game_reminders;
create trigger reset_game_reminder before update on public.game_reminders
  for each row execute function public.reset_game_reminder();

-- Picks the reminders that are due and marks them sent, in one step, so two
-- runs at once can't both send. A reminder that is more than 30 minutes late
-- (the job was down) is marked sent without going out: by then the game is
-- well under way and a "starts soon" message would be wrong.
create or replace function public.claim_game_reminders()
returns table (user_id uuid, game jsonb, starts_at timestamptz, minutes_before int, tokens text[])
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  return query
  with due as (
    update public.game_reminders r
       set sent_at = now()
     where r.sent_at is null
       and r.starts_at <= now() + interval '1 hour'
       and r.starts_at - r.minutes_before * interval '1 minute' <= now()
     returning r.user_id, r.game, r.starts_at, r.minutes_before,
               r.starts_at - r.minutes_before * interval '1 minute' as remind_at
  )
  select d.user_id, d.game, d.starts_at, d.minutes_before,
         coalesce((select array_agg(t.token) from public.push_tokens t where t.user_id = d.user_id), '{}')
    from due d
   where d.remind_at > now() - interval '30 minutes';
end;
$$;
revoke all on function public.claim_game_reminders() from public, anon, authenticated;

-- Old reminders aren't worth keeping once the game is long over.
create or replace function public.prune_game_reminders()
returns void
language sql security definer set search_path = public
as $$
  delete from public.game_reminders where starts_at < now() - interval '2 days';
$$;
revoke all on function public.prune_game_reminders() from public, anon, authenticated;
