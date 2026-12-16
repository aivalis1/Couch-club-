-- People you may know: friend suggestions on Find friends and the feed.
--
-- people_you_may_know() ranks people you aren't connected with yet by what you
-- have in common:
--   * mutual friends (accepted friendships on both sides),
--   * private groups you are both in,
--   * teams you both follow,
--   * shows and films you both tapped Loved it on (only counted for people who
--     left "Share what I love" on).
-- It never suggests you, anyone you are already friends with or have a request
-- with either way, anyone you hid from suggestions, or anyone with a block
-- either way. It hands back counts and at most one example name (a mutual
-- friend, a group, a team), never anyone's full lists.

create table if not exists public.friend_suggestion_hides (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  hidden_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hidden_id),
  check (user_id <> hidden_id)
);

alter table public.friend_suggestion_hides enable row level security;
drop policy if exists "own suggestion hides" on public.friend_suggestion_hides;
create policy "own suggestion hides" on public.friend_suggestion_hides for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.friend_suggestion_hides to authenticated;

create or replace function public.people_you_may_know(p_limit int default 20)
returns table (
  user_id uuid,
  mutual_friends int,
  mutual_name text,
  shared_groups int,
  group_name text,
  shared_teams int,
  team_name text,
  shared_loves int
)
language sql stable security definer set search_path = public
as $$
  with me as (
    select auth.uid() as id
  ),
  my_links as (
    select case when f.requester_id = me.id then f.addressee_id else f.requester_id end as id, f.status
      from public.friendships f, me
      where me.id in (f.requester_id, f.addressee_id)
  ),
  my_friends as (
    select id from my_links where status = 'accepted'
  ),
  excluded as (
    select id from me
    union select id from my_links
    union select h.hidden_id from public.friend_suggestion_hides h, me where h.user_id = me.id
  ),
  fof as (
    select distinct case when f.requester_id = mf.id then f.addressee_id else f.requester_id end as cand, mf.id as via
      from my_friends mf
      join public.friendships f on f.status = 'accepted' and mf.id in (f.requester_id, f.addressee_id)
  ),
  grp as (
    select distinct other.user_id as cand, g.id as group_id, g.name
      from public.group_members mine
      join me on mine.user_id = me.id
      join public.group_members other on other.group_id = mine.group_id
      join public.groups g on g.id = mine.group_id
  ),
  teams as (
    select distinct other.user_id as cand, other.team_external_id, other.name
      from public.team_follows mine
      join me on mine.user_id = me.id
      join public.team_follows other on other.provider = mine.provider and other.team_external_id = mine.team_external_id
  ),
  loves as (
    select distinct other.user_id as cand, other.title_id
      from public.library_entries mine
      join me on mine.user_id = me.id
      join public.library_entries other on other.title_id = mine.title_id and other.favorite
      join public.profiles p on p.id = other.user_id and p.share_loves
      where mine.favorite
  ),
  cands as (
    select cand from fof union select cand from grp union select cand from teams union select cand from loves
  ),
  scored as (
    select c.cand,
      (select count(*) from fof where fof.cand = c.cand)::int as mutual_friends,
      (select coalesce(p.display_name, '@' || p.username) from fof join public.profiles p on p.id = fof.via
         where fof.cand = c.cand order by p.display_name nulls last limit 1) as mutual_name,
      (select count(*) from grp where grp.cand = c.cand)::int as shared_groups,
      (select grp.name from grp where grp.cand = c.cand order by grp.name limit 1) as group_name,
      (select count(*) from teams where teams.cand = c.cand)::int as shared_teams,
      (select teams.name from teams where teams.cand = c.cand order by teams.name limit 1) as team_name,
      (select count(*) from loves where loves.cand = c.cand)::int as shared_loves
    from cands c
    join public.profiles p on p.id = c.cand
    where c.cand not in (select id from excluded)
      and not public.has_blocked((select id from me), c.cand)
      and not public.has_blocked(c.cand, (select id from me))
  )
  select cand, mutual_friends, mutual_name, shared_groups, group_name, shared_teams, team_name, shared_loves
    from scored
    order by mutual_friends * 10 + shared_groups * 6 + shared_teams * 4 + least(shared_loves, 10) * 2 desc, cand
    limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke all on function public.people_you_may_know(int) from public, anon;
grant execute on function public.people_you_may_know(int) to authenticated;
