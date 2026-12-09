-- Direct messages between friends, and sending a post or show to a friend.
--
-- A message goes from one person to one friend. It can be text, a show, a
-- post from the feed, or a mix. Only friends can start a message, and nobody
-- sees messages from someone they blocked or who blocked them. A shared post
-- follows the post's own rules: a public post shows in full, with who posted
-- it (so the friend can open their profile and add them). A friends-only post
-- shows only to the author's friends; anyone else sees just the show.
--
-- Needs the report-and-block migration (20261209000002) first.

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) <= 2000),
  title_id uuid references public.titles (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  hidden boolean not null default false, -- set by moderation
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  check (coalesce(char_length(btrim(body)), 0) > 0 or title_id is not null or post_id is not null)
);
create index if not exists direct_messages_recipient_idx on public.direct_messages (recipient_id, created_at desc);
create index if not exists direct_messages_sender_idx on public.direct_messages (sender_id, created_at desc);

alter table public.direct_messages enable row level security;

-- You see the messages you sent and got, except with someone either of you blocked.
drop policy if exists "read own messages" on public.direct_messages;
create policy "read own messages" on public.direct_messages for select to authenticated
  using (
    not hidden
    and (
      (sender_id = auth.uid() and not public.has_blocked(auth.uid(), recipient_id) and not public.has_blocked(recipient_id, auth.uid()))
      or (recipient_id = auth.uid() and not public.has_blocked(auth.uid(), sender_id) and not public.has_blocked(sender_id, auth.uid()))
    )
  );

-- Send: only as yourself, only to a friend, not across a block, and only a
-- post you can see yourself.
drop policy if exists "message friends" on public.direct_messages;
create policy "message friends" on public.direct_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and not hidden
    and read_at is null
    and public.are_friends(auth.uid(), recipient_id)
    and not public.has_blocked(auth.uid(), recipient_id)
    and not public.has_blocked(recipient_id, auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
  );

-- A shared post's show comes from the post itself, so the friend always sees the show.
create or replace function public.direct_message_fill_post()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.post_id is not null then
    select p.title_id into new.title_id from public.posts p where p.id = new.post_id;
  end if;
  return new;
end;
$$;
revoke all on function public.direct_message_fill_post() from public, anon, authenticated;
drop trigger if exists direct_message_fill_post on public.direct_messages;
create trigger direct_message_fill_post before insert on public.direct_messages
  for each row execute function public.direct_message_fill_post();

-- Unsend your own message.
drop policy if exists "delete own messages" on public.direct_messages;
create policy "delete own messages" on public.direct_messages for delete to authenticated
  using (sender_id = auth.uid());

grant select, insert, delete on public.direct_messages to authenticated;

-- Mark a conversation read (no direct updates, so nothing else can change).
create or replace function public.mark_messages_read(p_from uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.direct_messages set read_at = now()
    where recipient_id = auth.uid() and sender_id = p_from and read_at is null;
$$;
revoke all on function public.mark_messages_read(uuid) from public, anon;
grant execute on function public.mark_messages_read(uuid) to authenticated;

-- Messages can be reported too.
alter table public.reports drop constraint if exists reports_target_kind_check;
alter table public.reports add constraint reports_target_kind_check
  check (target_kind in ('drop', 'review', 'profile', 'group', 'post', 'comment', 'message'));

-- The owner's report list, now with messages (same as before otherwise).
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
      union all
      select m.sender_id, concat_ws(' · ', nullif(m.body, ''), ti.name) from public.direct_messages m
        left join public.titles ti on ti.id = m.title_id
        where r.target_kind = 'message' and m.id::text = r.target_id
    ) t on true
    left join public.profiles ap on ap.id = t.author_id
    where r.status = 'open'
    order by r.created_at desc
    limit 200;
end;
$$;
revoke all on function public.owner_reports() from public, anon;
grant execute on function public.owner_reports() to authenticated;

-- The owner acts on a report: 'remove' takes it down, 'dismiss' closes it.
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
    elsif r.target_kind = 'message' then
      update public.direct_messages set hidden = true where id::text = r.target_id;
    end if;
  end if;
  update public.reports
    set status = case when p_action = 'remove' then 'actioned' else 'dismissed' end, resolved_at = now()
    where target_kind = r.target_kind and target_id = r.target_id and status = 'open';
end;
$$;
revoke all on function public.owner_resolve_report(uuid, text) from public, anon;
grant execute on function public.owner_resolve_report(uuid, text) to authenticated;

-- Live updates through Supabase Realtime, where it exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
exception when duplicate_object then null;
end $$;
