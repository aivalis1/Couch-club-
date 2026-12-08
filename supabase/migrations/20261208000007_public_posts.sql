-- Posts can be public: every signed-in member sees them, not just friends.
-- A second read policy (policies add up), so the friends rule stays as it was.
alter table public.posts add column if not exists visibility text not null default 'friends'
  check (visibility in ('friends', 'public'));
create index if not exists posts_public_created_idx on public.posts (created_at desc) where visibility = 'public';

create policy "read public posts" on public.posts for select to authenticated using (
  visibility = 'public'
  and not hidden
  and not public.has_blocked(auth.uid(), author_id)
  and not public.has_blocked(author_id, auth.uid())
);
