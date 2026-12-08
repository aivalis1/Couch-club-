-- The Watch tab and profiles.
--
-- Rows on the Watch tab are shelves: a category is a chip ("Nerdy docs"),
-- each shelf in it is a row ("WW2 docs"), and its shelf_items are the titles
-- the person loved for that row. The app shows TMDB picks based on them.
--
-- library_entries carries the person's marks on a title:
--   saved = true       -> in Saved
--   favorite = true    -> "Loved it"
--   status = 'gave_up' -> "Not for me", never suggested again
-- A title can be saved without any watch status, so status may be empty.

alter table public.library_entries add column if not exists saved boolean not null default false;
alter table public.library_entries alter column status drop not null;
create index if not exists library_entries_saved_idx on public.library_entries (user_id) where saved;

-- Profile photo and name for the feed.
alter table public.profiles add column if not exists avatar_url text check (char_length(avatar_url) <= 500);

-- Profile photos live in a public bucket, one folder per person:
-- avatars/<user id>/<file>. Anyone can view them; only the owner can write.
-- Plain Postgres (the access-rule tests) has no storage schema, so skip it there.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
    on conflict (id) do nothing;

    execute $p$
      create policy "upload own avatar" on storage.objects for insert to authenticated
        with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
    $p$;
    execute $p$
      create policy "replace own avatar" on storage.objects for update to authenticated
        using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
        with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
    $p$;
    -- Uploading with upsert also needs to see your own files.
    execute $p$
      create policy "see own avatar" on storage.objects for select to authenticated
        using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
    $p$;
    execute $p$
      create policy "delete own avatar" on storage.objects for delete to authenticated
        using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
    $p$;
  end if;
end
$$;
