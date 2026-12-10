-- Calmer email alerts, and a Notifications screen on Profile.
--
-- Messages no longer email the moment they're sent. A scheduled job (the
-- message-emails Edge Function, every 5 minutes) emails someone only when a
-- friend's message has sat unread for 30 minutes, and then only once for that
-- conversation until they open it. If they read it, or reply, in time, no
-- email goes out, so a back-and-forth chat never emails at all.
--
-- notification_settings holds each person's choices. No row means the
-- defaults: every email on.
--
-- Needs the direct-messages migration (20261209000003) first.

create table if not exists public.notification_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email_messages boolean not null default true,
  email_friend_requests boolean not null default true,
  email_groups boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_settings enable row level security;

drop policy if exists "own notification settings" on public.notification_settings;
create policy "own notification settings" on public.notification_settings for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.notification_settings from anon;
grant select, insert, update on public.notification_settings to authenticated;

-- When each conversation last emailed. Server only: nobody reads it from the app.
create table if not exists public.message_email_log (
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  emailed_at timestamptz not null default now(),
  primary key (recipient_id, sender_id)
);
alter table public.message_email_log enable row level security;
revoke all on public.message_email_log from public, anon, authenticated;

-- Picks the conversations that are due an email, and marks them emailed, in
-- one step so two runs at once can't both send. A conversation is due when:
--   * its oldest unread message is older than p_delay (and newer than 2 days,
--     so turning this on doesn't email about old messages),
--   * the person hasn't replied since then (they're chatting, just elsewhere),
--   * it hasn't emailed since that message came in (one email until they open it),
--   * the person has message emails on, and neither of them blocked the other.
create or replace function public.claim_message_emails(p_delay interval default interval '30 minutes')
returns table (
  recipient_id uuid,
  sender_id uuid,
  unread int,
  last_body text,
  last_title text
)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('claim_message_emails'));
  return query
  with due as (
    select m.recipient_id, m.sender_id, count(*)::int as unread, min(m.created_at) as first_unread
      from public.direct_messages m
      where m.read_at is null and not m.hidden
      group by m.recipient_id, m.sender_id
      having min(m.created_at) < now() - p_delay
         and min(m.created_at) > now() - interval '2 days'
  ),
  picked as (
    select d.* from due d
      left join public.notification_settings s on s.user_id = d.recipient_id
      left join public.message_email_log l on l.recipient_id = d.recipient_id and l.sender_id = d.sender_id
      where coalesce(s.email_messages, true)
        and (l.emailed_at is null or l.emailed_at < d.first_unread)
        and not public.has_blocked(d.recipient_id, d.sender_id)
        and not public.has_blocked(d.sender_id, d.recipient_id)
        and not exists (
          select 1 from public.direct_messages r
            where r.sender_id = d.recipient_id and r.recipient_id = d.sender_id and r.created_at > d.first_unread
        )
  ),
  claimed as (
    insert into public.message_email_log as l (recipient_id, sender_id, emailed_at)
      select p.recipient_id, p.sender_id, now() from picked p
      on conflict on constraint message_email_log_pkey do update set emailed_at = excluded.emailed_at
      returning l.recipient_id, l.sender_id
  )
  select p.recipient_id, p.sender_id, p.unread, last.body, last.title
    from picked p
    join claimed c on c.recipient_id = p.recipient_id and c.sender_id = p.sender_id
    left join lateral (
      select m.body, t.name as title
        from public.direct_messages m left join public.titles t on t.id = m.title_id
        where m.recipient_id = p.recipient_id and m.sender_id = p.sender_id and m.read_at is null and not m.hidden
        order by m.created_at desc
        limit 1
    ) last on true;
end;
$$;
revoke all on function public.claim_message_emails(interval) from public, anon, authenticated;
grant execute on function public.claim_message_emails(interval) to service_role;
