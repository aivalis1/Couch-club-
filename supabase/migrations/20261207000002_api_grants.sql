-- Newer Supabase projects no longer grant table access to the API roles by
-- default, so without this the app gets "permission denied" on every table.
-- Row-level security still decides which rows each person can see or change;
-- these grants only let the signed-in role reach the tables at all.
-- anon gets nothing: every app screen past sign-in uses a signed-in session.

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

-- Keep tables added by later migrations reachable too.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant all on tables to service_role;

-- The row-level-security helpers and the sign-up trigger are security
-- definer functions; signed-out callers have no reason to run them.
revoke execute on function public.has_blocked(uuid, uuid) from public, anon;
revoke execute on function public.is_group_member(uuid, uuid) from public, anon;
revoke execute on function public.is_group_owner(uuid, uuid) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- Revoking from public also drops the signed-in role, which the policies need.
grant execute on function public.has_blocked(uuid, uuid) to authenticated, service_role;
grant execute on function public.is_group_member(uuid, uuid) to authenticated, service_role;
grant execute on function public.is_group_owner(uuid, uuid) to authenticated, service_role;
grant execute on function public.handle_new_user() to supabase_auth_admin;
