-- Reactions on group chat messages: like, dislike, love, laugh, wow or sad.
--
-- Each member has at most one reaction per message; picking another one
-- replaces it. Reactions follow the message's own rules: whoever can read the
-- message can see its reactions and add theirs.

create table if not exists public.group_message_reactions (
  message_id uuid not null references public.group_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reaction text not null check (reaction in ('like', 'dislike', 'love', 'laugh', 'wow', 'sad')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists group_message_reactions_user_idx on public.group_message_reactions (user_id);

alter table public.group_message_reactions enable row level security;

-- The lookups in group_messages go through its own policies, so they only
-- find messages this person can read.
drop policy if exists "read reactions on visible messages" on public.group_message_reactions;
create policy "read reactions on visible messages" on public.group_message_reactions for select to authenticated
  using (
    exists (select 1 from public.group_messages m where m.id = message_id)
    and not public.has_blocked(auth.uid(), user_id)
  );
drop policy if exists "react to visible messages" on public.group_message_reactions;
create policy "react to visible messages" on public.group_message_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.group_messages m where m.id = message_id));
drop policy if exists "change own reaction" on public.group_message_reactions;
create policy "change own reaction" on public.group_message_reactions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.group_messages m where m.id = message_id));
drop policy if exists "remove own reaction" on public.group_message_reactions;
create policy "remove own reaction" on public.group_message_reactions for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.group_message_reactions to authenticated;
grant all on public.group_message_reactions to service_role;
