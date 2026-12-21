-- Group chat emails, and phone notifications for friend requests.
--
-- Until now only direct messages emailed. Group chats now email the same calm
-- way: once a group message has sat unread for 30 minutes, the person gets one
-- email for that group, and no more until they open it. Writing in the group
-- in the meantime counts as reading it, so an active chat never emails. It
-- follows the same "Messages" email switch under Profile > Notifications.
--
-- A friend request now also shows a banner on the person's iPhone, with its own
-- switch (push_friend_requests). Like message pushes, it's sent by the database
-- through pg_net, so it works whichever app sent the request.
--
-- Needs the notification-settings (20261210000001), group-unread
-- (20261208000006), group-post-sharing (20261210000002) and push-notifications
-- (20261216000002) migrations first. Safe to run more than once.

-- When each person last got an email about each group. Server only.
create table if not exists public.group_email_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  emailed_at timestamptz not null default now(),
  primary key (user_id, group_id)
);
alter table public.group_email_log enable row level security;
revoke all on public.group_email_log from public, anon, authenticated;

-- Picks the group chats that are due an email and marks them emailed, in one
-- step, so two runs at once can't both send. A group is due for someone when:
--   * their oldest unread message there is older than p_delay (and newer than
--     2 days, so this doesn't email about old messages),
--   * they haven't written in the group since then,
--   * it hasn't emailed them since that message came in,
--   * they have message emails on.
-- Messages from people they blocked, or who blocked them, don't count.
create or replace function public.claim_group_emails(p_delay interval default interval '30 minutes')
returns table (
  user_id uuid,
  group_id uuid,
  group_name text,
  unread int,
  last_sender_id uuid,
  last_body text,
  last_title text
)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('claim_group_emails'));
  return query
  with due as (
    select gm.user_id, gm.group_id, count(m.id)::int as unread, min(m.created_at) as first_unread
      from public.group_members gm
      join public.group_messages m
        on m.group_id = gm.group_id
       and m.created_at > gm.last_read_at
       and m.sender_id <> gm.user_id
       and not m.hidden
       and not public.has_blocked(gm.user_id, m.sender_id)
       and not public.has_blocked(m.sender_id, gm.user_id)
      group by gm.user_id, gm.group_id
      having min(m.created_at) < now() - p_delay
         and min(m.created_at) > now() - interval '2 days'
  ),
  picked as (
    select d.* from due d
      left join public.notification_settings s on s.user_id = d.user_id
      left join public.group_email_log l on l.user_id = d.user_id and l.group_id = d.group_id
      where coalesce(s.email_messages, true)
        and (l.emailed_at is null or l.emailed_at < d.first_unread)
        and not exists (
          select 1 from public.group_messages r
            where r.group_id = d.group_id and r.sender_id = d.user_id and r.created_at > d.first_unread
        )
  ),
  claimed as (
    insert into public.group_email_log as l (user_id, group_id, emailed_at)
      select p.user_id, p.group_id, now() from picked p
      on conflict on constraint group_email_log_pkey do update set emailed_at = excluded.emailed_at
      returning l.user_id, l.group_id
  )
  select p.user_id, p.group_id, g.name::text, p.unread, last.sender_id, last.body, last.title
    from picked p
    join claimed c on c.user_id = p.user_id and c.group_id = p.group_id
    join public.groups g on g.id = p.group_id
    left join lateral (
      select m.sender_id, m.body, t.name::text as title
        from public.group_messages m left join public.titles t on t.id = m.title_id
        where m.group_id = p.group_id and m.sender_id <> p.user_id and not m.hidden
          and not public.has_blocked(p.user_id, m.sender_id)
          and not public.has_blocked(m.sender_id, p.user_id)
        order by m.created_at desc
        limit 1
    ) last on true;
end;
$$;
revoke all on function public.claim_group_emails(interval) from public, anon, authenticated;
grant execute on function public.claim_group_emails(interval) to service_role;

-- Phone notifications for friend requests.
alter table public.notification_settings
  add column if not exists push_friend_requests boolean not null default true;

create or replace function public.push_friend_request()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  sender text;
  pushes jsonb;
begin
  if new.status <> 'pending' then return new; end if;
  if public.has_blocked(new.addressee_id, new.requester_id) or public.has_blocked(new.requester_id, new.addressee_id) then
    return new;
  end if;
  if exists (select 1 from public.notification_settings s where s.user_id = new.addressee_id and not s.push_friend_requests) then
    return new;
  end if;
  select coalesce(p.display_name, '@' || p.username::text, 'Someone') into sender
    from public.profiles p where p.id = new.requester_id;
  select jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', 'Friend request',
      'body', coalesce(sender, 'Someone') || ' wants to be friends on Couch Club',
      'sound', 'default',
      'threadId', 'friend-requests',
      'data', jsonb_build_object('url', '/find')
    ))
    into pushes
    from public.push_tokens t where t.user_id = new.addressee_id;
  perform public.send_pushes(pushes);
  return new;
exception when others then
  -- A notification is never worth losing the friend request over.
  raise warning 'friend request push not sent: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.push_friend_request() from public, anon, authenticated;
drop trigger if exists push_friend_request on public.friendships;
create trigger push_friend_request after insert on public.friendships
  for each row execute function public.push_friend_request();
