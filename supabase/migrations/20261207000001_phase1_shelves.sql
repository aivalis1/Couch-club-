-- Phase 1: adding search results to shelves.
--
-- The catalog stays server-written. The catalog-import Edge Function fetches
-- a title from the metadata provider and saves it through
-- upsert_provider_title (service role only), so clients can never write
-- titles directly. Adding to a shelf goes through add_to_shelf, which runs
-- with the caller's rights, so row-level security still decides.

create index if not exists shelf_items_shelf_position_idx on public.shelf_items (shelf_id, position);

-- Saves a provider title in the catalog, or refreshes it, and returns our ID.
-- The advisory lock keeps two imports of the same title from racing.
create or replace function public.upsert_provider_title(t jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  tid uuid;
  p_provider text := t ->> 'provider';
  p_external_id text := t ->> 'externalId';
  p_kind text := t ->> 'kind';
  p_genres text[] := coalesce(array(select jsonb_array_elements_text(coalesce(t -> 'genres', '[]'::jsonb))), '{}');
begin
  if p_provider is null or p_external_id is null or coalesce(t ->> 'name', '') = '' then
    raise exception 'provider, externalId and name are required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_provider || ':' || p_external_id));

  select title_id into tid from public.external_ids
    where provider = p_provider and external_id = p_external_id;

  if tid is null then
    insert into public.titles (kind, name, overview, year, runtime_minutes, poster_path, genres, popularity)
    values (
      p_kind, t ->> 'name', t ->> 'overview', (t ->> 'year')::smallint,
      (t ->> 'runtimeMinutes')::smallint, t ->> 'posterPath', p_genres,
      coalesce((t ->> 'popularity')::real, 0)
    )
    returning id into tid;
    insert into public.external_ids (title_id, provider, external_id) values (tid, p_provider, p_external_id);
  else
    update public.titles set
      name = t ->> 'name',
      overview = coalesce(t ->> 'overview', overview),
      year = coalesce((t ->> 'year')::smallint, year),
      runtime_minutes = coalesce((t ->> 'runtimeMinutes')::smallint, runtime_minutes),
      poster_path = coalesce(t ->> 'posterPath', poster_path),
      genres = case when cardinality(p_genres) > 0 then p_genres else genres end,
      popularity = coalesce((t ->> 'popularity')::real, popularity),
      updated_at = now()
    where id = tid;
    update public.external_ids set fetched_at = now()
      where provider = p_provider and external_id = p_external_id;
  end if;
  return tid;
end;
$$;
-- Supabase grants new functions to anon and authenticated by default; take that back.
revoke all on function public.upsert_provider_title(jsonb) from public, anon, authenticated;
grant execute on function public.upsert_provider_title(jsonb) to service_role;

-- Pins a catalog title to the end of one of the caller's shelves.
-- Adding a title that is already there leaves it where it is.
create or replace function public.add_to_shelf(p_shelf uuid, p_title uuid)
returns void
language sql security invoker set search_path = public
as $$
  insert into public.shelf_items (shelf_id, title_id, user_id, source, position)
  select p_shelf, p_title, auth.uid(), 'pinned',
         coalesce((select max(position) + 1 from public.shelf_items where shelf_id = p_shelf), 0)
  on conflict (shelf_id, title_id) do nothing;
$$;
revoke all on function public.add_to_shelf(uuid, uuid) from public;
grant execute on function public.add_to_shelf(uuid, uuid) to authenticated;
