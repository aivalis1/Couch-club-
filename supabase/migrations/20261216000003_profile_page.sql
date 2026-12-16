-- Profile pages: a short "About you", up to six favorite shows and films, and
-- a page anyone can open by tapping someone's name.
--
-- What shows, and to whom:
--   * Anyone signed in (and not blocked) sees the photo, name, About you and
--     favorite shows, the same as the rest of profiles today.
--   * Only friends (and you) see the teams you follow, if "Show my teams" is
--     on (profiles.show_teams), and what you loved, if "Share what I love" is
--     on (profiles.share_loves).
--   * Posts keep their own rules (friends, or everyone for public posts).
--
-- team_follows and library_entries stay private: profile_page() hands back
-- only what the rules above allow. Safe to run more than once.

alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists favorites jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists show_teams boolean not null default true;

do $$
begin
  alter table public.profiles add constraint profiles_bio_length check (char_length(bio) <= 160);
exception when duplicate_object then null;
end $$;

-- Each favorite is a TMDB title as the app knows it:
-- {"kind": "show"|"movie", "id": "1399", "name": "...", "year": 2011, "poster": "/abc.jpg"}
do $$
begin
  alter table public.profiles add constraint profiles_favorites_shape check (
    jsonb_typeof(favorites) = 'array'
    and jsonb_array_length(favorites) <= 6
    and octet_length(favorites::text) <= 4000
  );
exception when duplicate_object then null;
end $$;

create or replace function public.profile_page(p_id uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with viewer as (select auth.uid() as me),
  target as (
    select p.*,
           (p.id = v.me) as mine,
           (p.id = v.me or public.are_friends(p.id, v.me)) as close
      from public.profiles p, viewer v
     where p.id = p_id
       and v.me is not null
       and not public.has_blocked(p.id, v.me)
       and not public.has_blocked(v.me, p.id)
  )
  select jsonb_build_object(
    'friends', (select count(*) from public.friendships f
                 where f.status = 'accepted' and t.id in (f.requester_id, f.addressee_id)),
    'is_friend', t.close and not t.mine,
    'teams', case when t.close and t.show_teams then coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', tf.team_external_id, 'name', tf.name, 'short_name', tf.short_name,
                 'badge_url', tf.badge_url, 'league_name', tf.league_name, 'sport', tf.sport)
               order by tf.created_at)
          from public.team_follows tf where tf.user_id = t.id), '[]'::jsonb) end,
    'loves', case when t.close and t.share_loves then coalesce((
        select jsonb_agg(jsonb_build_object('title_id', e.title_id, 'loved_at', e.loved_at) order by e.loved_at desc)
          from (select title_id, loved_at from public.library_entries
                 where user_id = t.id and favorite and loved_at is not null
                 order by loved_at desc limit 12) e), '[]'::jsonb) end,
    'loves_count', case when t.close and t.share_loves then (
        select count(*) from public.library_entries where user_id = t.id and favorite) end
  )
  from target t;
$$;
revoke all on function public.profile_page(uuid) from public, anon;
grant execute on function public.profile_page(uuid) to authenticated;
