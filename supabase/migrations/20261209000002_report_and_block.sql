-- Report and block, for App Store review (guideline 1.2: apps with things
-- people post must let you report it and block the person who posted it).
--
-- Blocking already hides posts, comments and chat both ways (has_blocked in
-- the read rules). This adds: reports on posts and comments, a block that also
-- ends any friendship or request between the two, friend requests from people
-- you blocked staying out of sight, and a Reports list for the owner, who can
-- take a post or comment down or dismiss the report.

-- Reports can now point at a post or a comment too.
alter table public.reports drop constraint if exists reports_target_kind_check;
alter table public.reports add constraint reports_target_kind_check
  check (target_kind in ('drop', 'review', 'profile', 'group', 'post', 'comment'));
grant insert on public.reports to authenticated;

-- Block someone. Also ends any friendship or friend request between you,
-- so their requests and posts go away at once. Runs as the caller, so the
-- usual rules apply (you can only block as yourself).
create or replace function public.block_user(p_user uuid)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'You can''t block yourself' using errcode = '22023';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), p_user) on conflict do nothing;
  delete from public.friendships
    where (requester_id = auth.uid() and addressee_id = p_user)
       or (requester_id = p_user and addressee_id = auth.uid());
end;
$$;
revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
grant select, insert, delete on public.blocks to authenticated;

-- You don't see friend requests (or friendships) with someone you blocked.
drop policy if exists "see own friendships" on public.friendships;
create policy "see own friendships" on public.friendships for select to authenticated
  using (
    (requester_id = auth.uid() and not public.has_blocked(auth.uid(), addressee_id))
    or (addressee_id = auth.uid() and not public.has_blocked(auth.uid(), requester_id))
  );

-- The owner's list of open reports, newest first, with what was reported.
create or replace function public.owner_reports()
returns table (
  id uuid,
  created_at timestamptz,
  target_kind text,
  target_id text,
  reason text,
  reporter_name text,
  author_id uuid,
  author_name text,
  content text
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then
    raise exception 'Only the owner can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.created_at, r.target_kind, r.target_id, r.reason,
      coalesce(rp.display_name, rp.username::text, 'Member'),
      t.author_id,
      coalesce(ap.display_name, ap.username::text, 'Member'),
      t.content
    from public.reports r
    left join public.profiles rp on rp.id = r.reporter_id
    left join lateral (
      select p.author_id, concat_ws(' · ', nullif(p.headline, ''), nullif(p.body, ''), ti.name) as content
        from public.posts p left join public.titles ti on ti.id = p.title_id
        where r.target_kind = 'post' and p.id::text = r.target_id
      union all
      select c.author_id, c.body from public.post_comments c
        where r.target_kind = 'comment' and c.id::text = r.target_id
      union all
      select pr.id, concat_ws(' · ', pr.display_name, '@' || pr.username::text) from public.profiles pr
        where r.target_kind = 'profile' and pr.id::text = r.target_id
    ) t on true
    left join public.profiles ap on ap.id = t.author_id
    where r.status = 'open'
    order by r.created_at desc
    limit 200;
end;
$$;
revoke all on function public.owner_reports() from public, anon;
grant execute on function public.owner_reports() to authenticated;

-- The owner acts on a report: 'remove' takes the post down (hidden) or deletes
-- the comment, or clears the profile's name and photo; 'dismiss' closes it.
create or replace function public.owner_resolve_report(p_report uuid, p_action text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r public.reports;
begin
  if not public.is_owner() then
    raise exception 'Only the owner can act on reports' using errcode = '42501';
  end if;
  if p_action not in ('remove', 'dismiss') then
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  select * into r from public.reports where id = p_report;
  if not found then
    raise exception 'No such report' using errcode = 'P0002';
  end if;
  if p_action = 'remove' then
    if r.target_kind = 'post' then
      update public.posts set hidden = true where id::text = r.target_id;
    elsif r.target_kind = 'comment' then
      delete from public.post_comments where id::text = r.target_id;
    elsif r.target_kind = 'profile' then
      update public.profiles set display_name = null, avatar_url = null where id::text = r.target_id;
    end if;
  end if;
  -- Close this report and any others about the same thing.
  update public.reports
    set status = case when p_action = 'remove' then 'actioned' else 'dismissed' end, resolved_at = now()
    where target_kind = r.target_kind and target_id = r.target_id and status = 'open';
end;
$$;
revoke all on function public.owner_resolve_report(uuid, text) from public, anon;
grant execute on function public.owner_resolve_report(uuid, text) to authenticated;
