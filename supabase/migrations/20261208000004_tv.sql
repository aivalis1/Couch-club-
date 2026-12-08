-- The TV app: signing in with your phone, and "Send to TV".
--
-- tv_links: the TV shows a short code (and a QR code for it). The person
-- approves it on their signed-in phone, and the TV, which kept a secret
-- only it knows, swaps the code for a sign-in. Only the tv-link Edge
-- Function (service role) touches this table.
create table public.tv_links (
  code text primary key check (code ~ '^[A-Z0-9]{8}$'),
  secret_hash text not null,
  user_id uuid references public.profiles (id) on delete cascade,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table public.tv_links enable row level security;
-- No policies: signed-in and signed-out clients can't read or write it directly.
revoke all on public.tv_links from anon, authenticated;

-- tv_casts: a show sent from the phone, for the person's TV to open.
create table public.tv_casts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('movie', 'show')),
  external_id text not null check (external_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 200),
  poster_path text check (char_length(poster_path) <= 200),
  created_at timestamptz not null default now(),
  opened_at timestamptz
);
create index tv_casts_user_created_idx on public.tv_casts (user_id, created_at desc);
alter table public.tv_casts enable row level security;
create policy "own casts" on public.tv_casts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
