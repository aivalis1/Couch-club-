-- Phone notifications for messages, with the unread count on the app icon.
--
-- The iPhone app saves its Expo push token here once the person allows
-- notifications. When a friend sends a direct message, or someone writes in a
-- group chat, the database itself asks Expo's push service (through pg_net) to
-- show a banner on each of the recipient's phones, and to set the red number on
-- the Couch Club icon to everything they haven't read yet (direct and group
-- messages together). The app keeps that number right while it's open, and
-- takes it down as chats are read.
--
-- Nobody gets a push from someone either of them blocked, and anyone can turn
-- message notifications off under Profile > Notifications (push_messages).
-- Without pg_net (plain Postgres, as in the tests) nothing is sent.
--
-- Needs the direct-messages (20261209000003), notification-settings
-- (20261210000001) and group-post-sharing (20261210000002) migrations first.
-- Safe to run more than once.

do $$
begin
  create extension if not exists pg_net with schema extensions;
exception when others then
  raise notice 'pg_net is not available, so no push notifications will be sent';
end $$;

create table if not exists public.push_tokens (
  token text primary key check (char_length(token) between 10 and 300),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null default 'ios' check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

-- Only the functions below touch tokens.
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from public, anon, authenticated;

alter table public.notification_settings
  add column if not exists push_messages boolean not null default true;

-- This phone now belongs to me. A token moves with whoever signed in last, so a
-- shared phone never shows the last person's messages.
create or replace function public.register_push_token(p_token text, p_platform text default 'ios')
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
    values (p_token, auth.uid(), coalesce(p_platform, 'ios'), now())
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

-- Signing out: stop sending to this phone.
create or replace function public.unregister_push_token(p_token text)
returns void
language sql security definer set search_path = public
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

-- Everything someone hasn't read: direct messages plus group chat messages, the
-- same counts the app shows on the Messages and Groups badges.
create or replace function public.unread_total(p_user uuid)
returns int
language sql stable security definer set search_path = public
as $$
  select (
    select count(*) from public.direct_messages m
      where m.recipient_id = p_user and m.read_at is null and not m.hidden
        and not public.has_blocked(p_user, m.sender_id)
        and not public.has_blocked(m.sender_id, p_user)
  )::int + (
    select count(m.id) from public.group_members gm
      join public.group_messages m
        on m.group_id = gm.group_id
       and m.created_at > gm.last_read_at
       and m.sender_id <> gm.user_id
       and not coalesce(m.hidden, false)
      where gm.user_id = p_user
  )::int;
$$;
revoke all on function public.unread_total(uuid) from public, anon, authenticated;

-- What a notification says about a message: its text, or what it shares.
create or replace function public.push_preview(p_body text, p_title_id uuid, p_post_id uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce(
    nullif(left(btrim(p_body), 180), ''),
    case when p_post_id is not null then 'Shared a post' end,
    (select 'Sent you ' || t.name from public.titles t where t.id = p_title_id),
    'Sent you a message'
  );
$$;
revoke all on function public.push_preview(text, uuid, uuid) from public, anon, authenticated;

-- Hands a batch of notifications to Expo's push service. pg_net sends it after
-- the message is saved, so sending a message never waits on it.
create or replace function public.send_pushes(p_messages jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_messages is null or jsonb_array_length(p_messages) = 0 then return; end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return; end if;
  -- Expo takes up to 100 notifications a request.
  for i in 0 .. (jsonb_array_length(p_messages) - 1) / 100 loop
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
      using 'https://exp.host/--/api/v2/push/send',
        (select jsonb_agg(e) from jsonb_array_elements(p_messages) with ordinality as x(e, n) where n > i * 100 and n <= (i + 1) * 100),
        '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb;
  end loop;
exception when others then
  -- A push is never worth losing the message over.
  raise warning 'push not sent: %', sqlerrm;
end;
$$;
revoke all on function public.send_pushes(jsonb) from public, anon, authenticated;

create or replace function public.push_direct_message()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  sender text;
  pushes jsonb;
begin
  if new.hidden then return new; end if;
  if public.has_blocked(new.recipient_id, new.sender_id) or public.has_blocked(new.sender_id, new.recipient_id) then
    return new;
  end if;
  if exists (select 1 from public.notification_settings s where s.user_id = new.recipient_id and not s.push_messages) then
    return new;
  end if;
  select coalesce(p.display_name, '@' || p.username::text, 'A friend') into sender
    from public.profiles p where p.id = new.sender_id;
  select jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', coalesce(sender, 'A friend'),
      'body', public.push_preview(new.body, new.title_id, new.post_id),
      'badge', public.unread_total(new.recipient_id),
      'sound', 'default',
      'threadId', 'chat-' || new.sender_id,
      'data', jsonb_build_object('url', '/chat/' || new.sender_id)
    ))
    into pushes
    from public.push_tokens t where t.user_id = new.recipient_id;
  perform public.send_pushes(pushes);
  return new;
end;
$$;
revoke all on function public.push_direct_message() from public, anon, authenticated;
drop trigger if exists push_direct_message on public.direct_messages;
create trigger push_direct_message after insert on public.direct_messages
  for each row execute function public.push_direct_message();

create or replace function public.push_group_message()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  sender text;
  group_name text;
  preview text;
  pushes jsonb;
begin
  if new.hidden then return new; end if;
  select coalesce(p.display_name, '@' || p.username::text, 'Someone') into sender
    from public.profiles p where p.id = new.sender_id;
  select g.name into group_name from public.groups g where g.id = new.group_id;
  preview := public.push_preview(new.body, new.title_id, new.post_id);
  select jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', coalesce(group_name, 'Your group'),
      'body', coalesce(sender, 'Someone') || ': ' || preview,
      'badge', public.unread_total(gm.user_id),
      'sound', 'default',
      'threadId', 'group-' || new.group_id,
      'data', jsonb_build_object('url', '/group/' || new.group_id)
    ))
    into pushes
    from public.group_members gm
    join public.push_tokens t on t.user_id = gm.user_id
    left join public.notification_settings s on s.user_id = gm.user_id
    where gm.group_id = new.group_id
      and gm.user_id <> new.sender_id
      and coalesce(s.push_messages, true)
      and not public.has_blocked(gm.user_id, new.sender_id)
      and not public.has_blocked(new.sender_id, gm.user_id);
  perform public.send_pushes(pushes);
  return new;
end;
$$;
revoke all on function public.push_group_message() from public, anon, authenticated;
drop trigger if exists push_group_message on public.group_messages;
create trigger push_group_message after insert on public.group_messages
  for each row execute function public.push_group_message();
