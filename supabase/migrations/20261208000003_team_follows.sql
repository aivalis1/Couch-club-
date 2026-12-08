-- Sports: the teams each person follows, from any league in the sports data
-- feed (Olympiacos as easily as the Yankees). The team's name and badge are
-- kept with the follow so the app can draw it without asking the feed.

create table public.team_follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null default 'thesportsdb' check (provider in ('thesportsdb')),
  team_external_id text not null check (team_external_id ~ '^[0-9]{1,10}$'),
  name text not null check (char_length(name) between 1 and 80),
  short_name text check (char_length(short_name) <= 20),
  badge_url text check (char_length(badge_url) <= 500),
  league_name text check (char_length(league_name) <= 80),
  sport text check (char_length(sport) <= 40),
  created_at timestamptz not null default now(),
  primary key (user_id, provider, team_external_id)
);

alter table public.team_follows enable row level security;
create policy "own team follows" on public.team_follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
