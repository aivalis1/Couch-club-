-- Unread group chat messages: each member keeps when they last read a group.
alter table public.group_members add column if not exists last_read_at timestamptz not null default now();

-- How many messages from other people each of my groups has since I last read it.
create or replace function public.my_unread_groups()
returns table (group_id uuid, unread bigint)
language sql
stable
security definer
set search_path = public
as $$
  select gm.group_id, count(m.id) as unread
  from public.group_members gm
  join public.group_messages m
    on m.group_id = gm.group_id
   and m.created_at > gm.last_read_at
   and m.sender_id <> gm.user_id
   and not coalesce(m.hidden, false)
  where gm.user_id = auth.uid()
  group by gm.group_id;
$$;

-- I've read this group up to now.
create or replace function public.mark_group_read(p_group uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.group_members set last_read_at = now()
  where group_id = p_group and user_id = auth.uid();
$$;

revoke all on function public.my_unread_groups() from public, anon;
revoke all on function public.mark_group_read(uuid) from public, anon;
grant execute on function public.my_unread_groups() to authenticated;
grant execute on function public.mark_group_read(uuid) to authenticated;
