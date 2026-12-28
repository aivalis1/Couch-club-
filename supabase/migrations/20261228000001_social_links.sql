-- Social accounts on the profile page: usernames for Instagram, TikTok, X and
-- so on. Only the username is stored, never a web address, and the app builds
-- the link itself, so a profile can't point anywhere but those sites.
--
-- Anyone signed in (and not blocked) can see them, the same as About you.
-- Safe to run more than once.

alter table public.profiles add column if not exists social_links jsonb not null default '{}'::jsonb;

-- {"instagram": "steve", "x": "steve_tv"}
do $$
begin
  alter table public.profiles add constraint profiles_social_links_shape check (
    jsonb_typeof(social_links) = 'object'
    and social_links - array['instagram', 'tiktok', 'x', 'facebook', 'youtube', 'threads', 'snapchat'] = '{}'::jsonb
    and not jsonb_path_exists(social_links, 'strict $.* ? (@.type() != "string")')
    and not jsonb_path_exists(social_links, 'strict $.* ? (!(@ like_regex "^[A-Za-z0-9._-]{1,50}$"))')
  );
exception when duplicate_object then null;
end $$;

-- Taking a reported profile down also clears its social accounts and About
-- you. Otherwise the same as in 20261209000003_direct_messages.sql.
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
      update public.profiles set display_name = null, avatar_url = null, bio = null, social_links = '{}'::jsonb where id::text = r.target_id;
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
