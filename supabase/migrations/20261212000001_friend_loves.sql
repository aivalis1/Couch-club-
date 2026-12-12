-- Friends' "Loved it" in the feed.
--
-- When a friend taps Loved it on a show or film, it can show up in your feed
-- as a small grouped card ("Alex and 2 friends loved Severance"). What people
-- save or love stays private otherwise: the app never reads a friend's
-- library_entries directly for this; friend_loves() hands back only:
--   * titles loved in the last p_days days (14 by default),
--   * by accepted friends of the caller,
--   * who left "Share what I love" on (profiles.share_loves, on by default),
--   * with no block either way.
--
-- library_entries.loved_at records when Loved it was tapped (cleared when
-- it's taken back), so other changes to the entry don't bump it back up.

alter table public.profiles add column if not exists share_loves boolean not null default true;

alter table public.library_entries add column if not exists loved_at timestamptz;
update public.library_entries set loved_at = updated_at where favorite and loved_at is null;

create or replace function public.stamp_loved_at()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.favorite and (tg_op = 'INSERT' or not coalesce(old.favorite, false)) then
    new.loved_at := now();
  elsif not new.favorite then
    new.loved_at := null;
  elsif tg_op = 'UPDATE' then
    new.loved_at := old.loved_at; -- the app can't move it
  end if;
  return new;
end;
$$;

drop trigger if exists library_entries_loved_at on public.library_entries;
create trigger library_entries_loved_at before insert or update on public.library_entries
  for each row execute function public.stamp_loved_at();

create index if not exists library_entries_loved_idx on public.library_entries (user_id, loved_at desc) where favorite;

create or replace function public.friend_loves(p_days int default 14)
returns table (user_id uuid, title_id uuid, loved_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select e.user_id, e.title_id, e.loved_at
    from public.friendships f
    cross join lateral (select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as friend_id) x
    join public.profiles p on p.id = x.friend_id and p.share_loves
    join public.library_entries e on e.user_id = x.friend_id
    where f.status = 'accepted'
      and auth.uid() in (f.requester_id, f.addressee_id)
      and e.favorite
      and e.loved_at > now() - make_interval(days => least(greatest(p_days, 1), 60))
      and not public.has_blocked(auth.uid(), x.friend_id)
      and not public.has_blocked(x.friend_id, auth.uid())
    order by e.loved_at desc
    limit 300;
$$;
revoke all on function public.friend_loves(int) from public, anon;
grant execute on function public.friend_loves(int) to authenticated;
