-- Share a feed post into a group chat, the same way you can send one to a friend.
--
-- A group chat message can now carry a post. The post follows its own rules:
-- members who can see it get the full post (who posted it and what they said);
-- anyone else in the group still sees the show. You can only share a post you
-- can see yourself.
--
-- Safe to run more than once.

alter table public.group_messages
  add column if not exists post_id uuid references public.posts (id) on delete set null;

-- A message is text, a show, a post, or a mix.
alter table public.group_messages drop constraint if exists group_messages_check;
alter table public.group_messages drop constraint if exists group_messages_has_content;
alter table public.group_messages add constraint group_messages_has_content
  check (coalesce(char_length(body), 0) > 0 or title_id is not null or post_id is not null);

-- Write in a group you're in, and only share a post you can see.
drop policy if exists "members write chat" on public.group_messages;
create policy "members write chat" on public.group_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and not hidden
    and public.is_group_member(group_id, auth.uid())
    and (post_id is null or exists (select 1 from public.posts p where p.id = post_id))
  );

-- A shared post's show comes from the post itself, so every member sees the show.
create or replace function public.group_message_fill_post()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.post_id is not null then
    select p.title_id into new.title_id from public.posts p where p.id = new.post_id;
  end if;
  return new;
end;
$$;
revoke all on function public.group_message_fill_post() from public, anon, authenticated;
drop trigger if exists group_message_fill_post on public.group_messages;
create trigger group_message_fill_post before insert on public.group_messages
  for each row execute function public.group_message_fill_post();
