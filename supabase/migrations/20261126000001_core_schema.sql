-- Couch Club core schema (phase 0).
-- Every user-owned table has row-level security. Catalog, availability and
-- sports tables are written only by server jobs (service role) and are
-- readable by any signed-in user.

create extension if not exists citext;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username citext unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 50),
  country char(2) not null default 'US',
  my_services text[] not null default '{}',
  spoiler_shield boolean not null default true,
  activity_visible_to_friends boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'tvos', 'android', 'androidtv')),
  push_token text,
  last_seen_at timestamptz not null default now(),
  unique (user_id, push_token)
);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create or replace function public.has_blocked(blocker uuid, blocked uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.blocks where blocker_id = blocker and blocked_id = blocked);
$$;

-- Written only by the RevenueCat webhook (service role).
create table public.entitlements (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'premium')),
  status text not null default 'active' check (status in ('active', 'trial', 'grace', 'expired')),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

create or replace function public.is_premium(uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.entitlements e
    where e.user_id = uid
      and e.plan = 'premium'
      and e.status in ('active', 'trial', 'grace')
      and (e.expires_at is null or e.expires_at > now())
  );
$$;

-- ---------------------------------------------------------------------------
-- Catalog (our own IDs; provider IDs live in external_ids)
-- ---------------------------------------------------------------------------

create table public.titles (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('movie', 'show')),
  name text not null,
  original_name text,
  overview text,
  year smallint,
  runtime_minutes smallint,
  poster_path text,
  backdrop_path text,
  genres text[] not null default '{}',
  -- Enriched once by the AI tagging job.
  topics text[] not null default '{}',
  tone real check (tone between 0 and 1), -- 0 easygoing, 1 academic
  format text,
  popularity real not null default 0,
  updated_at timestamptz not null default now()
);
create index titles_name_idx on public.titles using gin (to_tsvector('simple', name));

create table public.external_ids (
  title_id uuid not null references public.titles (id) on delete cascade,
  provider text not null check (provider in ('tmdb', 'tvmaze', 'tvdb', 'imdb', 'watchmode')),
  external_id text not null,
  fetched_at timestamptz not null default now(),
  primary key (provider, external_id)
);
create index external_ids_title_idx on public.external_ids (title_id);

create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles (id) on delete cascade,
  season smallint not null,
  number smallint not null,
  name text,
  air_date date,
  unique (title_id, season, number)
);

create table public.availability (
  title_id uuid not null references public.titles (id) on delete cascade,
  country char(2) not null,
  service text not null,
  offer text not null check (offer in ('subscription', 'free', 'ads', 'rent', 'buy')),
  -- Phase 1 opens the service app; per-title links arrive with Watchmode.
  deep_link_ios text,
  deep_link_android text,
  leaving_at date,
  first_seen_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  primary key (title_id, country, service, offer)
);

-- ---------------------------------------------------------------------------
-- Home board: categories > shelves > items
-- ---------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index categories_user_idx on public.categories (user_id, position);

create table public.shelves (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  position int not null default 0,
  -- Rules for matched shelves (Premium): include/exclude topics, format,
  -- length, tone range, learn-from flags. Shape validated by the API.
  rules jsonb,
  rules_hash text,
  notify_friend_drops boolean not null default false,
  notify_starts_streaming boolean not null default false,
  created_at timestamptz not null default now()
);
create index shelves_category_idx on public.shelves (category_id, position);

create table public.shelf_items (
  shelf_id uuid not null references public.shelves (id) on delete cascade,
  title_id uuid not null references public.titles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null default 'pinned' check (source in ('pinned', 'matched')),
  position int not null default 0,
  added_at timestamptz not null default now(),
  primary key (shelf_id, title_id)
);

-- Cached AI scores, reused until the shelf's rules_hash changes.
create table public.shelf_matches (
  shelf_id uuid not null references public.shelves (id) on delete cascade,
  title_id uuid not null references public.titles (id) on delete cascade,
  rules_hash text not null,
  score smallint not null check (score between 0 and 100),
  reason text check (char_length(reason) <= 140),
  scored_at timestamptz not null default now(),
  primary key (shelf_id, title_id)
);

-- Free plan limits, enforced in the database so every client obeys them.
create or replace function public.enforce_free_limits()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  if public.is_premium(new.user_id) then
    return new;
  end if;
  if tg_table_name = 'categories' then
    select count(*) into n from public.categories where user_id = new.user_id;
    if n >= 3 then
      raise exception 'Free plan allows 3 categories' using errcode = 'P0001';
    end if;
  elsif tg_table_name = 'shelves' then
    select count(*) into n from public.shelves where user_id = new.user_id;
    if tg_op = 'INSERT' and n >= 10 then
      raise exception 'Free plan allows 10 shelves' using errcode = 'P0001';
    end if;
    if new.rules is not null then
      raise exception 'Shelf rules need Premium' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger categories_free_limit before insert on public.categories
  for each row execute function public.enforce_free_limits();
create trigger shelves_free_limit before insert or update of rules on public.shelves
  for each row execute function public.enforce_free_limits();

-- ---------------------------------------------------------------------------
-- Watch journal
-- ---------------------------------------------------------------------------

create table public.library_entries (
  user_id uuid not null references public.profiles (id) on delete cascade,
  title_id uuid not null references public.titles (id) on delete cascade,
  status text not null check (status in ('watching', 'want', 'watched', 'gave_up')),
  favorite boolean not null default false,
  rating smallint check (rating between 1 and 10), -- half stars: 1 = 0.5 stars
  review text check (char_length(review) <= 5000),
  started_at date,
  finished_at date,
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id)
);

create table public.episode_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  episode_id uuid not null references public.episodes (id) on delete cascade,
  watched_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

create table public.watch_goals (
  user_id uuid not null references public.profiles (id) on delete cascade,
  year smallint not null,
  target smallint not null check (target between 1 and 1000),
  primary key (user_id, year)
);

-- ---------------------------------------------------------------------------
-- Groups and drops
-- ---------------------------------------------------------------------------

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 50),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.invites (
  token text primary key default encode(extensions.gen_random_bytes(16), 'hex'),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days',
  max_uses int not null default 25,
  uses int not null default 0
);

create table public.drops (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  title_id uuid not null references public.titles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  recipient_id uuid references public.profiles (id) on delete cascade,
  note text check (char_length(note) <= 500),
  hidden boolean not null default false, -- set by moderation
  created_at timestamptz not null default now(),
  check ((group_id is null) <> (recipient_id is null))
);
create index drops_group_idx on public.drops (group_id, created_at desc);
create index drops_recipient_idx on public.drops (recipient_id, created_at desc);

create table public.drop_reactions (
  drop_id uuid not null references public.drops (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (drop_id, user_id)
);

create or replace function public.is_group_member(gid uuid, uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = uid);
$$;

create or replace function public.is_group_owner(gid uuid, uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.groups where id = gid and owner_id = uid);
$$;

create or replace function public.free_group_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_premium(new.user_id)
     and (select count(*) from public.group_members where user_id = new.user_id) >= 1 then
    raise exception 'Free plan allows 1 group' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger group_members_free_limit before insert on public.group_members
  for each row execute function public.free_group_limit();

-- ---------------------------------------------------------------------------
-- Sports
-- ---------------------------------------------------------------------------

create table public.leagues (
  id text primary key, -- e.g. 'nfl', 'nba', 'mlb', 'nhl', 'epl'
  name text not null,
  provider_id text not null
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  league_id text not null references public.leagues (id),
  name text not null,
  short_name text,
  badge_url text,
  provider_id text not null unique
);

create table public.fixtures (
  id uuid primary key default gen_random_uuid(),
  league_id text not null references public.leagues (id),
  home_team_id uuid references public.teams (id),
  away_team_id uuid references public.teams (id),
  starts_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'final', 'postponed')),
  home_score smallint,
  away_score smallint,
  provider_id text not null unique,
  updated_at timestamptz not null default now()
);
create index fixtures_start_idx on public.fixtures (starts_at);

create table public.follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  league_id text references public.leagues (id) on delete cascade,
  remind_minutes_before smallint not null default 30,
  check ((team_id is null) <> (league_id is null)),
  unique nulls not distinct (user_id, team_id, league_id)
);

-- ---------------------------------------------------------------------------
-- Notifications, moderation, privacy
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  body text not null,
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_kind text not null check (target_kind in ('drop', 'review', 'profile', 'group')),
  target_id text not null,
  reason text not null check (char_length(reason) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  ai_flag text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null check (kind in ('export', 'delete')),
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- New users get a profile and a free entitlement.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.entitlements (user_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.blocks enable row level security;
alter table public.entitlements enable row level security;
alter table public.titles enable row level security;
alter table public.external_ids enable row level security;
alter table public.episodes enable row level security;
alter table public.availability enable row level security;
alter table public.categories enable row level security;
alter table public.shelves enable row level security;
alter table public.shelf_items enable row level security;
alter table public.shelf_matches enable row level security;
alter table public.library_entries enable row level security;
alter table public.episode_progress enable row level security;
alter table public.watch_goals enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.invites enable row level security;
alter table public.drops enable row level security;
alter table public.drop_reactions enable row level security;
alter table public.leagues enable row level security;
alter table public.teams enable row level security;
alter table public.fixtures enable row level security;
alter table public.follows enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.data_requests enable row level security;

-- Shared read-only data for signed-in users.
create policy "read catalog" on public.titles for select to authenticated using (true);
create policy "read external ids" on public.external_ids for select to authenticated using (true);
create policy "read episodes" on public.episodes for select to authenticated using (true);
create policy "read availability" on public.availability for select to authenticated using (true);
create policy "read leagues" on public.leagues for select to authenticated using (true);
create policy "read teams" on public.teams for select to authenticated using (true);
create policy "read fixtures" on public.fixtures for select to authenticated using (true);

-- Profiles: anyone signed in can see a profile unless they are blocked by it.
create policy "read profiles" on public.profiles for select to authenticated
  using (not public.has_blocked(profiles.id, auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Owner-only tables.
create policy "own devices" on public.devices for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own blocks" on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
create policy "read own entitlement" on public.entitlements for select to authenticated
  using (user_id = auth.uid());
create policy "own categories" on public.categories for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own shelves" on public.shelves for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid()));
create policy "own shelf items" on public.shelf_items for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
    and exists (select 1 from public.shelves s where s.id = shelf_id and s.user_id = auth.uid()));
create policy "read own shelf matches" on public.shelf_matches for select to authenticated
  using (exists (select 1 from public.shelves s where s.id = shelf_id and s.user_id = auth.uid()));
create policy "own episode progress" on public.episode_progress for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own watch goals" on public.watch_goals for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own follows" on public.follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "mark notifications read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "file reports" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid());
create policy "read own data requests" on public.data_requests for select to authenticated
  using (user_id = auth.uid());
create policy "file data requests" on public.data_requests for insert to authenticated
  with check (user_id = auth.uid());

-- Journal: owners write; friends in a shared group read when the owner allows it.
create policy "own library" on public.library_entries for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "friends read library" on public.library_entries for select to authenticated
  using (
    exists (
      select 1
      from public.group_members mine
      join public.group_members theirs on theirs.group_id = mine.group_id
      join public.profiles p on p.id = theirs.user_id
      where mine.user_id = auth.uid()
        and theirs.user_id = library_entries.user_id
        and p.activity_visible_to_friends
    )
    and not public.has_blocked(library_entries.user_id, auth.uid())
  );

-- Groups.
create policy "members read groups" on public.groups for select to authenticated
  using (owner_id = auth.uid() or public.is_group_member(id, auth.uid()));
create policy "create groups" on public.groups for insert to authenticated
  with check (owner_id = auth.uid());
create policy "owner updates group" on public.groups for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes group" on public.groups for delete to authenticated
  using (owner_id = auth.uid());

create policy "members read members" on public.group_members for select to authenticated
  using (public.is_group_member(group_id, auth.uid()));
-- Joining by invite goes through the accept_invite function; owners add themselves on create.
create policy "owner joins own group" on public.group_members for insert to authenticated
  with check (user_id = auth.uid() and public.is_group_owner(group_id, auth.uid()));
create policy "leave group" on public.group_members for delete to authenticated
  using (user_id = auth.uid());

create policy "members read invites" on public.invites for select to authenticated
  using (public.is_group_member(group_id, auth.uid()));
create policy "members create invites" on public.invites for insert to authenticated
  with check (created_by = auth.uid() and public.is_group_member(group_id, auth.uid()));

-- Drops: group drops for members, direct drops for sender and recipient; blocked senders hidden.
create policy "read drops" on public.drops for select to authenticated
  using (
    not hidden
    and (
      (group_id is not null and public.is_group_member(group_id, auth.uid()))
      or recipient_id = auth.uid()
      or sender_id = auth.uid()
    )
    and not public.has_blocked(auth.uid(), drops.sender_id)
  );
create policy "send drops" on public.drops for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (
      (group_id is not null and public.is_group_member(group_id, auth.uid()))
      or (recipient_id is not null
          and not public.has_blocked(recipient_id, auth.uid()))
    )
  );
create policy "delete own drops" on public.drops for delete to authenticated
  using (sender_id = auth.uid());

create policy "read reactions" on public.drop_reactions for select to authenticated
  using (exists (select 1 from public.drops d where d.id = drop_id));
create policy "own reactions" on public.drop_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.drops d where d.id = drop_id));
create policy "remove own reactions" on public.drop_reactions for delete to authenticated
  using (user_id = auth.uid());

-- Accept an invite link: checks expiry and use count, then joins the group.
create or replace function public.accept_invite(invite_token text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  inv public.invites;
begin
  select * into inv from public.invites where token = invite_token for update;
  if inv is null or inv.expires_at < now() or inv.uses >= inv.max_uses then
    raise exception 'Invite is invalid or expired' using errcode = 'P0001';
  end if;
  insert into public.group_members (group_id, user_id) values (inv.group_id, auth.uid())
    on conflict do nothing;
  update public.invites set uses = uses + 1 where token = invite_token;
  return inv.group_id;
end;
$$;
revoke all on function public.accept_invite(text) from public;
grant execute on function public.accept_invite(text) to authenticated;

-- Create a group and its owner membership in one step.
create or replace function public.create_group(group_name text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  gid uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = 'P0001';
  end if;
  insert into public.groups (name, owner_id) values (group_name, auth.uid()) returning id into gid;
  insert into public.group_members (group_id, user_id, role) values (gid, auth.uid(), 'owner');
  return gid;
end;
$$;
revoke all on function public.create_group(text) from public;
grant execute on function public.create_group(text) to authenticated;
