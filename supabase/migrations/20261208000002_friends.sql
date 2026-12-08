-- Friends: friend requests, the feed, likes, and group chat.
--
-- Friends see each other's posts. A friendship starts as a request from one
-- person and becomes friends when the other accepts it. Private groups
-- already exist (groups, group_members); this adds their chat, where a
-- message can carry a show, and lets members add their friends directly.

create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- One friendship per pair, whichever way round it was asked.
create unique index friendships_pair_idx on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id);

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;
revoke all on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated, service_role;

alter table public.friendships enable row level security;
create policy "see own friendships" on public.friendships for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());
-- Ask: only as yourself, only as a request, and not to someone who blocked you.
create policy "send friend requests" on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and accepted_at is null
    and not public.has_blocked(addressee_id, auth.uid()));
-- Either side can cancel, decline or unfriend.
create policy "end friendships" on public.friendships for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- Only the person asked can accept, through this function (no direct updates).
create or replace function public.accept_friend(p_from uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.friendships set status = 'accepted', accepted_at = now()
    where requester_id = p_from and addressee_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'No friend request from them' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.accept_friend(uuid) from public, anon;
grant execute on function public.accept_friend(uuid) to authenticated;

-- Posts on the feed: what someone is watching, or recommends, or both.
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title_id uuid not null references public.titles (id) on delete cascade,
  watching boolean not null default false,
  recommend boolean not null default false,
  headline text check (char_length(headline) <= 80),
  body text check (char_length(body) <= 1000),
  hidden boolean not null default false, -- set by moderation
  created_at timestamptz not null default now(),
  check (watching or recommend)
);
create index posts_author_created_idx on public.posts (author_id, created_at desc);

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;

create policy "read friends' posts" on public.posts for select to authenticated
  using (
    author_id = auth.uid()
    or (not hidden and public.are_friends(author_id, auth.uid()) and not public.has_blocked(auth.uid(), author_id)
        and not public.has_blocked(author_id, auth.uid()))
  );
create policy "write own posts" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and not hidden);
create policy "edit own posts" on public.posts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid() and not hidden);
create policy "delete own posts" on public.posts for delete to authenticated
  using (author_id = auth.uid());

create policy "read likes on visible posts" on public.post_likes for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "like visible posts" on public.post_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id));
create policy "unlike" on public.post_likes for delete to authenticated
  using (user_id = auth.uid());

-- Group chat. A message is text, a show, or both.
create table public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) <= 2000),
  title_id uuid references public.titles (id) on delete set null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (coalesce(char_length(body), 0) > 0 or title_id is not null)
);
create index group_messages_group_created_idx on public.group_messages (group_id, created_at desc);

alter table public.group_messages enable row level security;
create policy "members read chat" on public.group_messages for select to authenticated
  using (not hidden and public.is_group_member(group_id, auth.uid()) and not public.has_blocked(auth.uid(), sender_id));
create policy "members write chat" on public.group_messages for insert to authenticated
  with check (sender_id = auth.uid() and not hidden and public.is_group_member(group_id, auth.uid()));
create policy "delete own messages" on public.group_messages for delete to authenticated
  using (sender_id = auth.uid());

-- A group member adds one of their friends to the group.
create or replace function public.add_group_member(p_group uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_group_member(p_group, auth.uid()) then
    raise exception 'Only members can add people' using errcode = '42501';
  end if;
  if not public.are_friends(auth.uid(), p_user) then
    raise exception 'You can only add your friends' using errcode = '42501';
  end if;
  insert into public.group_members (group_id, user_id) values (p_group, p_user) on conflict do nothing;
end;
$$;
revoke all on function public.add_group_member(uuid, uuid) from public, anon;
grant execute on function public.add_group_member(uuid, uuid) to authenticated;

-- Live chat and feed updates through Supabase Realtime, where it exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.group_messages, public.posts;
  end if;
end
$$;
