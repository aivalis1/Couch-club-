-- Emails and phone notifications when someone comments on your post.
--
-- Nothing told a post's author about new comments. Now:
--   * an iPhone banner goes out as soon as the comment is saved (push_comments),
--   * an email goes out a couple of minutes later (email_comments), sent by the
--     scheduled message-emails function. Comments that arrive together on one
--     post go in one email, so a busy post doesn't flood the inbox.
-- Both are on by default and can be turned off under Profile > Notifications.
-- Your own comments on your own post, and comments from someone either of you
-- blocked, never notify. Only comments from now on count.
--
-- Needs the post-comments (20261208000005), notification-settings
-- (20261210000001), push-notifications (20261216000002) and sports-feed
-- (20261218000002) migrations first. Safe to run more than once.

alter table public.notification_settings
  add column if not exists email_comments boolean not null default true,
  add column if not exists push_comments boolean not null default true;

-- When the email step looked at a comment. Server bookkeeping only: the app
-- never reads or writes it. Existing comments count as handled.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'post_comments' and column_name = 'notified_at'
  ) then
    alter table public.post_comments add column notified_at timestamptz;
    update public.post_comments set notified_at = now();
  end if;
end $$;
create index if not exists post_comments_unnotified_idx on public.post_comments (created_at) where notified_at is null;
revoke update on public.post_comments from authenticated;

-- What a post is about, for a notification: the show, the game or the team.
create or replace function public.post_label(p_post uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce(
    t.name::text,
    case when p.game is not null then (p.game ->> 'homeTeamName') || ' v ' || (p.game ->> 'awayTeamName') end,
    p.team ->> 'name'
  )
  from public.posts p left join public.titles t on t.id = p.title_id
  where p.id = p_post;
$$;
revoke all on function public.post_label(uuid) from public, anon, authenticated;

-- Picks the comments that are due an email and marks them handled, in one
-- step, so two runs at once can't both send. A comment is due once it's
-- p_delay old (and newer than 2 days). Every due comment is marked, but only
-- authors with comment emails on get a row: one per post, with how many new
-- comments it has and the latest one.
create or replace function public.claim_comment_emails(p_delay interval default interval '2 minutes')
returns table (
  owner_id uuid,
  post_id uuid,
  post_label text,
  comments int,
  last_author_id uuid,
  last_body text
)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('claim_comment_emails'));
  return query
  with claimed as (
    update public.post_comments c set notified_at = now()
      where c.notified_at is null
        and c.created_at < now() - p_delay
      returning c.id, c.post_id, c.author_id, c.body, c.created_at
  ),
  due as (
    select p.author_id as owner_id, c.*
      from claimed c
      join public.posts p on p.id = c.post_id
      left join public.notification_settings s on s.user_id = p.author_id
      where c.author_id <> p.author_id
        and not p.hidden
        and c.created_at > now() - interval '2 days'
        and coalesce(s.email_comments, true)
        and not public.has_blocked(p.author_id, c.author_id)
        and not public.has_blocked(c.author_id, p.author_id)
  )
  select d.owner_id, d.post_id, public.post_label(d.post_id), count(*)::int,
         (array_agg(d.author_id order by d.created_at desc))[1],
         (array_agg(d.body order by d.created_at desc))[1]
    from due d
    group by d.owner_id, d.post_id;
end;
$$;
revoke all on function public.claim_comment_emails(interval) from public, anon, authenticated;
grant execute on function public.claim_comment_emails(interval) to service_role;

-- The banner, as soon as the comment is saved.
create or replace function public.push_post_comment()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  owner uuid;
  sender text;
  label text;
  pushes jsonb;
begin
  select p.author_id into owner from public.posts p where p.id = new.post_id and not p.hidden;
  if owner is null or owner = new.author_id then return new; end if;
  if public.has_blocked(owner, new.author_id) or public.has_blocked(new.author_id, owner) then
    return new;
  end if;
  if exists (select 1 from public.notification_settings s where s.user_id = owner and not s.push_comments) then
    return new;
  end if;
  select coalesce(p.display_name, '@' || p.username::text, 'Someone') into sender
    from public.profiles p where p.id = new.author_id;
  label := public.post_label(new.post_id);
  select jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', coalesce(sender, 'Someone') || ' commented on your post',
      'body', case when label is not null then label || ': ' else '' end || left(btrim(new.body), 180),
      'sound', 'default',
      'threadId', 'post-' || new.post_id,
      'data', jsonb_build_object('url', '/post?id=' || new.post_id)
    ))
    into pushes
    from public.push_tokens t where t.user_id = owner;
  perform public.send_pushes(pushes);
  return new;
exception when others then
  -- A notification is never worth losing the comment over.
  raise warning 'comment push not sent: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.push_post_comment() from public, anon, authenticated;
drop trigger if exists push_post_comment on public.post_comments;
create trigger push_post_comment after insert on public.post_comments
  for each row execute function public.push_post_comment();
