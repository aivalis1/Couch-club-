-- Let people see whether they have ever signed in a TV, so the app only offers
-- "Send to TV" once a TV is linked. Read-only, and only their own rows.
create policy "read own tv links" on public.tv_links
  for select to authenticated
  using (user_id = (select auth.uid()));
