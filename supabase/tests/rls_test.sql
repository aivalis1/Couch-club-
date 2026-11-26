-- Access-rule tests. Each check raises if the rule is broken; psql runs with
-- ON_ERROR_STOP so the first failure fails the run.
grant usage on schema public, auth, extensions to authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

create function pg_temp.expect_error(stmt text, label text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL: expected an error: %', label;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'ok: % (%)', label, sqlerrm;
end $$;

create function pg_temp.expect_eq(actual bigint, expected bigint, label text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (expected %, got %)', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003');
insert into titles (id, kind, name) values ('10000000-0000-0000-0000-000000000001', 'show', 'Test Show');

select pg_temp.expect_eq((select count(*) from profiles), 3, 'signup creates profiles');
select pg_temp.expect_eq((select count(*) from entitlements where plan = 'free'), 3, 'signup creates free entitlements');

set role authenticated;

-- User 1 builds a board and a group.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into categories (user_id, name) select auth.uid(), 'c' || g from generate_series(1, 3) g;
select pg_temp.expect_error($$insert into categories (user_id, name) values (auth.uid(), 'c4')$$, 'free plan stops a 4th category');
select pg_temp.expect_error($$insert into shelves (category_id, user_id, name, rules) select id, auth.uid(), 's', '{}' from categories limit 1$$, 'free plan stops shelf rules');
insert into shelves (category_id, user_id, name) select id, auth.uid(), 'Docs' from categories limit 1;
select create_group('Pals') as gid \gset
insert into invites (token, group_id, created_by) values ('tok', :'gid', auth.uid());
insert into drops (sender_id, title_id, group_id, note) values (auth.uid(), '10000000-0000-0000-0000-000000000001', :'gid', 'watch this');
insert into library_entries (user_id, title_id, status) values (auth.uid(), '10000000-0000-0000-0000-000000000001', 'watching');
select pg_temp.expect_error($$select create_group('Second')$$, 'free plan allows one group');
select pg_temp.expect_eq((select count(*) from entitlements), 1, 'users see only their own entitlement');
update entitlements set plan = 'premium';
select pg_temp.expect_eq((select count(*) from entitlements where plan = 'premium'), 0, 'users cannot grant themselves Premium');

-- User 3 is not in the group.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from drops), 0, 'outsider sees no drops');
select pg_temp.expect_eq((select count(*) from categories), 0, 'outsider sees no one else''s board');
select pg_temp.expect_eq((select count(*) from library_entries), 0, 'outsider sees no journal');
select pg_temp.expect_error(format($$insert into drops (sender_id, title_id, group_id) values (auth.uid(), '10000000-0000-0000-0000-000000000001', %L)$$, :'gid'), 'outsider cannot drop into the group');

-- User 2 joins by invite.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select accept_invite('tok');
select pg_temp.expect_eq((select count(*) from drops), 1, 'member sees group drops');
select pg_temp.expect_eq((select count(*) from library_entries), 1, 'member sees a friend''s journal');
select pg_temp.expect_eq((select count(*) from categories), 0, 'member still cannot see a friend''s board');
select pg_temp.expect_error($$select accept_invite('nope')$$, 'bad invite token is refused');

-- User 1 blocks user 2.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into blocks values (auth.uid(), '00000000-0000-0000-0000-000000000002');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.expect_eq((select count(*) from library_entries), 0, 'blocked user loses journal access');
select pg_temp.expect_eq((select count(*) from profiles where id = '00000000-0000-0000-0000-000000000001'), 0, 'blocked user cannot see the blocker''s profile');
select pg_temp.expect_error($$insert into drops (sender_id, title_id, recipient_id) values (auth.uid(), '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001')$$, 'blocked user cannot send a direct drop');

-- Premium lifts the limits.
reset role;
update entitlements set plan = 'premium' where user_id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into categories (user_id, name) values (auth.uid(), 'c4');
update shelves set rules = '{"include": ["ww2"]}' where user_id = auth.uid();
select pg_temp.expect_eq((select count(*) from shelves where rules is not null), 1, 'Premium can add shelf rules');

reset role;
\echo ALL ACCESS-RULE TESTS PASSED
