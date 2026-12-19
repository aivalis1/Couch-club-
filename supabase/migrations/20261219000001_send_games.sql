-- Send a game (or a team) to friends and groups, without posting it.
--
-- A message to a friend or a group can now carry a game or a team, the same
-- small copy a sports post keeps. Posting stays optional: when you post and
-- send at once, the message carries the post and the game, so anyone in the
-- group who can't see the post (it's friends only) still sees the game.
--
-- Safe to run more than once.

alter table public.direct_messages add column if not exists game jsonb;
alter table public.direct_messages add column if not exists team jsonb;
alter table public.group_messages add column if not exists game jsonb;
alter table public.group_messages add column if not exists team jsonb;

-- Same limits as on posts: a game needs both teams, a team needs a name.
alter table public.direct_messages drop constraint if exists direct_messages_game_check;
alter table public.direct_messages add constraint direct_messages_game_check check (
  game is null or (
    jsonb_typeof(game) = 'object'
    and octet_length(game::text) <= 4000
    and coalesce(char_length(btrim(game ->> 'homeTeamName')), 0) > 0
    and coalesce(char_length(btrim(game ->> 'awayTeamName')), 0) > 0
  )
);
alter table public.direct_messages drop constraint if exists direct_messages_team_check;
alter table public.direct_messages add constraint direct_messages_team_check check (
  team is null or (
    jsonb_typeof(team) = 'object'
    and octet_length(team::text) <= 2000
    and coalesce(char_length(btrim(team ->> 'name')), 0) > 0
  )
);
alter table public.group_messages drop constraint if exists group_messages_game_check;
alter table public.group_messages add constraint group_messages_game_check check (
  game is null or (
    jsonb_typeof(game) = 'object'
    and octet_length(game::text) <= 4000
    and coalesce(char_length(btrim(game ->> 'homeTeamName')), 0) > 0
    and coalesce(char_length(btrim(game ->> 'awayTeamName')), 0) > 0
  )
);
alter table public.group_messages drop constraint if exists group_messages_team_check;
alter table public.group_messages add constraint group_messages_team_check check (
  team is null or (
    jsonb_typeof(team) = 'object'
    and octet_length(team::text) <= 2000
    and coalesce(char_length(btrim(team ->> 'name')), 0) > 0
  )
);

-- A message is text, a show, a post, a game, a team, or a mix.
alter table public.direct_messages drop constraint if exists direct_messages_check1;
alter table public.direct_messages drop constraint if exists direct_messages_has_content;
alter table public.direct_messages add constraint direct_messages_has_content
  check (coalesce(char_length(btrim(body)), 0) > 0 or title_id is not null or post_id is not null or game is not null or team is not null);
alter table public.group_messages drop constraint if exists group_messages_has_content;
alter table public.group_messages add constraint group_messages_has_content
  check (coalesce(char_length(body), 0) > 0 or title_id is not null or post_id is not null or game is not null or team is not null);

-- Notifications say what was sent: "Sent you Giants v Browns".
create or replace function public.push_preview(p_body text, p_title_id uuid, p_post_id uuid, p_game jsonb, p_team jsonb)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce(
    nullif(left(btrim(p_body), 180), ''),
    case when p_post_id is not null then 'Shared a post' end,
    (select 'Sent you ' || t.name from public.titles t where t.id = p_title_id),
    case when p_game is not null then 'Sent you ' || (p_game ->> 'homeTeamName') || ' v ' || (p_game ->> 'awayTeamName') end,
    case when p_team is not null then 'Sent you ' || (p_team ->> 'name') end,
    'Sent you a message'
  );
$$;
revoke all on function public.push_preview(text, uuid, uuid, jsonb, jsonb) from public, anon, authenticated;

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
      'body', public.push_preview(new.body, new.title_id, new.post_id, new.game, new.team),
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
  preview := public.push_preview(new.body, new.title_id, new.post_id, new.game, new.team);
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
