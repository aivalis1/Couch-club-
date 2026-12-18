-- A sports feed next to the shows feed.
--
-- Every post now has a topic: 'shows' (a show or film, as before) or 'sports'
-- (a game or a team). The app shows three feeds: Shows, Sports, and All (both).
--
-- Only sports go in the sports feed: a sports post must be about a game or a
-- team, and can't carry a show. A shows post must still be about a show or
-- film, and can't carry a game. The game and team are kept as a small copy
-- (like game_reminders does), since games come from outside feeds, not our
-- own tables.
--
-- Comments, likes, reports, blocks, public/friends audience and sending a post
-- to friends or groups all work the same for both kinds.
--
-- Safe to run more than once.

alter table public.posts add column if not exists topic text not null default 'shows';
alter table public.posts add column if not exists game jsonb;
alter table public.posts add column if not exists team jsonb;
alter table public.posts alter column title_id drop not null;

alter table public.posts drop constraint if exists posts_topic_check;
alter table public.posts add constraint posts_topic_check check (topic in ('shows', 'sports'));

-- A game copy needs both teams; a team copy needs a name. Kept small.
alter table public.posts drop constraint if exists posts_game_check;
alter table public.posts add constraint posts_game_check check (
  game is null or (
    jsonb_typeof(game) = 'object'
    and octet_length(game::text) <= 4000
    and coalesce(char_length(btrim(game ->> 'homeTeamName')), 0) > 0
    and coalesce(char_length(btrim(game ->> 'awayTeamName')), 0) > 0
  )
);
alter table public.posts drop constraint if exists posts_team_check;
alter table public.posts add constraint posts_team_check check (
  team is null or (
    jsonb_typeof(team) = 'object'
    and octet_length(team::text) <= 2000
    and coalesce(char_length(btrim(team ->> 'name')), 0) > 0
  )
);

-- The old rule (watching or recommend) now only applies to shows posts.
alter table public.posts drop constraint if exists posts_check;
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check check (
  (topic = 'shows' and title_id is not null and game is null and team is null and (watching or recommend))
  or (topic = 'sports' and title_id is null and (game is not null or team is not null))
);

create index if not exists posts_topic_created_idx on public.posts (topic, created_at desc);
