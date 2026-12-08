-- Comments on feed posts. Anyone who can see a post (its author and the
-- author's friends) can comment on it. You can delete your own comments,
-- and the post's author can delete any comment on their post.

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_created_idx on public.post_comments (post_id, created_at);

alter table public.post_comments enable row level security;

-- The posts subquery runs under posts' own row-level security, so these follow who can see the post.
drop policy if exists "read comments on visible posts" on public.post_comments;
create policy "read comments on visible posts" on public.post_comments for select to authenticated
  using (
    exists (select 1 from public.posts p where p.id = post_id)
    and not public.has_blocked(auth.uid(), author_id)
    and not public.has_blocked(author_id, auth.uid())
  );

drop policy if exists "comment on visible posts" on public.post_comments;
create policy "comment on visible posts" on public.post_comments for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id));

drop policy if exists "delete own comments or comments on own posts" on public.post_comments;
create policy "delete own comments or comments on own posts" on public.post_comments for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid())
  );

grant select, insert, delete on public.post_comments to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.post_comments;
  end if;
exception when duplicate_object then null;
end $$;
