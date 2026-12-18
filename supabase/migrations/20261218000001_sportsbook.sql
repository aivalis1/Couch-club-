-- "Place a bet" on games: link your betting app (DraftKings, FanDuel...).
--
-- Couch Club never signs in to a sportsbook or sees bets. It only remembers
-- which betting app someone picked, so a game's page can say "Place a bet on
-- DraftKings" and open that app. 'none' means "don't show betting at all".
--
-- This is kept in its own table, not on profiles, because profiles are
-- readable by everyone signed in and whether someone bets is their business.
-- Safe to run more than once.

create table if not exists public.betting_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  sportsbook text not null check (sportsbook ~ '^[a-z0-9-]{1,30}$'),
  updated_at timestamptz not null default now()
);

alter table public.betting_prefs enable row level security;

drop policy if exists "own betting prefs" on public.betting_prefs;
create policy "own betting prefs" on public.betting_prefs for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.betting_prefs from public, anon, authenticated;
grant select, insert, update, delete on public.betting_prefs to authenticated;
