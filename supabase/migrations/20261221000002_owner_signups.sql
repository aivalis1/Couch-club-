-- Owner page: a Sign-ups list. Every account (Couch Club is free, so that's
-- everyone who signed up), newest first, with their email, how they signed
-- up, whether they confirmed their email and when they last signed in.
-- Same function as before with one more key, 'signups'.

create or replace function public.owner_stats()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  result jsonb;
  month_start timestamptz := date_trunc('month', now());
begin
  if not public.is_owner() then
    raise exception 'owner only' using errcode = '42501';
  end if;

  with owner_events as (
    select e.* from (
      select s.user_id, 'Made a Watch row' kind, s.created_at happened from shelves s
      union all select i.user_id, 'Loved a title', i.added_at from shelf_items i
      union all select p.author_id, 'Posted', p.created_at from posts p
      union all select c.author_id, 'Commented', c.created_at from post_comments c
      union all select l.user_id, 'Liked a post', l.created_at from post_likes l
      union all select m.sender_id, 'Group chat', m.created_at from group_messages m
      union all select g.owner_id, 'Started a group', g.created_at from groups g
      union all select f.requester_id, 'Friend request', f.created_at from friendships f
      union all select t.user_id, 'Followed a team', t.created_at from team_follows t
      union all select v.user_id, 'Sent to TV', v.created_at from tv_casts v
    ) e
    where e.user_id not in (select user_id from app_owners)
  )
  select jsonb_build_object(
    'people', (select count(*) from profiles),
    'people_7d', (select count(*) from profiles where created_at >= now() - interval '7 days'),
    'people_30d', (select count(*) from profiles where created_at >= now() - interval '30 days'),
    'active_7d', (select count(distinct user_id) from owner_events where happened >= now() - interval '7 days'),
    'active_30d', (select count(distinct user_id) from owner_events where happened >= now() - interval '30 days'),
    'friendships', (select count(*) from friendships where status = 'accepted'),
    'usage', coalesce((
      select jsonb_agg(jsonb_build_object('kind', kind, 'month', m, 'all', n) order by n desc)
      from (
        select kind, count(*) filter (where happened >= month_start) m, count(*) n
        from owner_events group by kind
      ) u
    ), '[]'::jsonb),
    'by_user', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1), 'Someone'),
        'email', u.email,
        'joined', p.created_at,
        'rows', b.rows, 'posts', b.posts, 'chats', b.chats, 'friends', b.friends,
        'actions', b.actions, 'last', b.last
      ) order by b.last desc nulls last)
      from profiles p
      join auth.users u on u.id = p.id
      left join lateral (
        select
          count(*) filter (where kind = 'Made a Watch row') rows,
          count(*) filter (where kind = 'Posted') posts,
          count(*) filter (where kind = 'Group chat') chats,
          (select count(*) from friendships f where f.status = 'accepted' and p.id in (f.requester_id, f.addressee_id)) friends,
          count(*) actions,
          max(happened) last
        from owner_events e where e.user_id = p.id
      ) b on true
      where p.id not in (select user_id from app_owners)
    ), '[]'::jsonb),
    'latest', coalesce((
      select jsonb_agg(jsonb_build_object('at', happened, 'name', name, 'kind', kind) order by happened desc)
      from (
        select e.happened, e.kind, coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1), 'Someone') name
        from owner_events e join profiles p on p.id = e.user_id join auth.users u on u.id = e.user_id
        union all
        select p.created_at, 'Signed up', coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1), 'Someone')
        from profiles p join auth.users u on u.id = p.id
        where p.id not in (select user_id from app_owners)
        order by 1 desc
        limit 30
      ) l
    ), '[]'::jsonb),
    'signups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1), 'Someone'),
        'email', u.email,
        'joined', p.created_at,
        'via', coalesce(u.raw_app_meta_data->>'provider', 'email'),
        'confirmed', (u.email_confirmed_at is not null or coalesce(u.raw_app_meta_data->>'provider', 'email') <> 'email'),
        'last_sign_in', u.last_sign_in_at
      ) order by p.created_at desc)
      from profiles p
      join auth.users u on u.id = p.id
      where p.id not in (select user_id from app_owners)
    ), '[]'::jsonb),
    'signups_by_month', coalesce((
      select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'count', n) order by m)
      from (
        select date_trunc('month', created_at) m, count(*) n
        from profiles
        where created_at >= month_start - interval '11 months'
        group by 1
      ) s
    ), '[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.owner_stats() from public, anon;
grant execute on function public.owner_stats() to authenticated;
