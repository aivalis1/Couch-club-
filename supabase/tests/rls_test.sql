-- Access-rule tests. Each check raises if the rule is broken; psql runs with
-- ON_ERROR_STOP so the first failure fails the run.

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

set role authenticated;

-- User 1 builds a board and a group.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into categories (user_id, name) select auth.uid(), 'c' || g from generate_series(1, 12) g;
select pg_temp.expect_eq((select count(*) from categories), 12, 'no limit on categories');
insert into shelves (category_id, user_id, name) select c.id, auth.uid(), 's' || g from categories c cross join generate_series(1, 3) g;
select pg_temp.expect_eq((select count(*) from shelves), 36, 'no limit on shelves');
update shelves set rules = '{"include": ["ww2"]}' where name = 's1';
select pg_temp.expect_eq((select count(*) from shelves where rules is not null), 12, 'everyone can add shelf rules');
select create_group('Pals') as gid \gset
insert into invites (token, group_id, created_by) values ('tok', :'gid', auth.uid());
insert into drops (sender_id, title_id, group_id, note) values (auth.uid(), '10000000-0000-0000-0000-000000000001', :'gid', 'watch this');
insert into library_entries (user_id, title_id, status) values (auth.uid(), '10000000-0000-0000-0000-000000000001', 'watching');
select create_group('Second');
select create_group('Third');
select pg_temp.expect_eq((select count(*) from groups), 3, 'no limit on groups');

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

-- Phase 1: importing titles and pinning them to shelves.
reset role;
set role service_role;
select upsert_provider_title('{"provider":"tmdb","externalId":"42","kind":"show","name":"The World at War","year":1973,"genres":["Documentary"]}') as imported \gset
select pg_temp.expect_eq((select count(*) from external_ids where provider = 'tmdb' and external_id = '42'), 1, 'import links the provider id');
select upsert_provider_title('{"provider":"tmdb","externalId":"42","kind":"show","name":"The World at War (1973)"}') as reimported \gset
select pg_temp.expect_eq((select count(*) from titles where id = :'reimported' and id = :'imported'
  and name = 'The World at War (1973)' and year = 1973), 1, 'importing again refreshes the same title');
select pg_temp.expect_error($$select upsert_provider_title('{"provider":"tmdb","kind":"show","name":"x"}')$$, 'import needs a provider id');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.expect_error($$select upsert_provider_title('{"provider":"tmdb","externalId":"99","kind":"movie","name":"Fake"}')$$, 'apps cannot write the catalog');
select pg_temp.expect_error($$insert into titles (kind, name) values ('movie', 'Fake')$$, 'apps cannot insert titles');
select id as shelf from shelves where name = 's2' limit 1 \gset
select add_to_shelf(:'shelf', '10000000-0000-0000-0000-000000000001');
select add_to_shelf(:'shelf', :'imported');
select add_to_shelf(:'shelf', :'imported');
select pg_temp.expect_eq((select count(*) from shelf_items where shelf_id = :'shelf'), 2, 'adding twice keeps one copy');
select pg_temp.expect_eq((select position from shelf_items where shelf_id = :'shelf' and title_id = :'imported'), 1, 'new titles go to the end');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_error(format($$select add_to_shelf(%L, %L)$$, :'shelf', :'imported'), 'cannot add to someone else''s shelf');
select pg_temp.expect_eq((select count(*) from shelf_items), 0, 'cannot see someone else''s shelf items');

reset role;

-- Watch tab: saving without a watch status, and profile photos.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into library_entries (user_id, title_id, saved) values (auth.uid(), '10000000-0000-0000-0000-000000000001', true);
select pg_temp.expect_eq((select count(*) from library_entries where saved and status is null), 1, 'a title can be saved with no watch status');
update library_entries set favorite = true, status = 'watched' where title_id = '10000000-0000-0000-0000-000000000001';
select pg_temp.expect_eq((select count(*) from library_entries where saved and favorite), 1, 'loved and saved together');
select pg_temp.expect_error($$insert into library_entries (user_id, title_id, saved) values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', true)$$, 'cannot save for someone else');
update profiles set avatar_url = 'https://example.test/a.jpg', display_name = 'Three' where id = auth.uid();
select pg_temp.expect_eq((select count(*) from profiles where id = auth.uid() and avatar_url is not null), 1, 'owner sets a profile photo');
update profiles set avatar_url = 'x' where id = '00000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.expect_eq((select count(*) from profiles where id = '00000000-0000-0000-0000-000000000001' and avatar_url is not null), 0, 'cannot change someone else''s photo');

-- Friends, feed and group chat. User 1 blocked user 2 above, so use users 1 and 3,
-- plus a fresh user 4.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-000000000004');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into posts (author_id, title_id, watching) values (auth.uid(), '10000000-0000-0000-0000-000000000001', true);
select pg_temp.expect_error($$insert into posts (author_id, title_id) values (auth.uid(), '10000000-0000-0000-0000-000000000001')$$, 'a post is watching, recommend or both');
select pg_temp.expect_error($$insert into posts (author_id, title_id, recommend) values ('00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', true)$$, 'cannot post as someone else');
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000003');
select pg_temp.expect_error($$insert into friendships (requester_id, addressee_id, status) values (auth.uid(), '00000000-0000-0000-0000-000000000004', 'accepted')$$, 'cannot skip the request');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from posts), 0, 'a pending request does not show posts');
select pg_temp.expect_eq((select count(*) from friendships), 1, 'the person asked sees the request');
select pg_temp.expect_error($$insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000001')$$, 'one friendship per pair');
select accept_friend('00000000-0000-0000-0000-000000000001');
select pg_temp.expect_eq((select count(*) from posts), 1, 'friends see each other''s posts');
insert into post_likes (post_id, user_id) select id, auth.uid() from posts;
select pg_temp.expect_eq((select count(*) from post_likes), 1, 'friends like posts');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from posts), 0, 'strangers see no posts');
select pg_temp.expect_error($$select accept_friend('00000000-0000-0000-0000-000000000001')$$, 'cannot accept a request meant for someone else');
select pg_temp.expect_error($$insert into post_likes (post_id, user_id) select id, auth.uid() from posts$$ || $$ union all select gen_random_uuid(), auth.uid()$$, 'cannot like a post you cannot see');

-- User 1 adds friend 3 to the Pals group; user 4 is not a friend.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select add_group_member(:'gid', '00000000-0000-0000-0000-000000000003');
select pg_temp.expect_error(format($$select add_group_member(%L, '00000000-0000-0000-0000-000000000004')$$, :'gid'), 'only friends can be added to a group');
insert into group_messages (group_id, sender_id, body) values (:'gid', auth.uid(), 'Movie night?');
insert into group_messages (group_id, sender_id, title_id) values (:'gid', auth.uid(), '10000000-0000-0000-0000-000000000001');
select pg_temp.expect_error(format($$insert into group_messages (group_id, sender_id) values (%L, auth.uid())$$, :'gid'), 'a message needs text or a show');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from group_messages), 2, 'a new member reads the chat');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from group_messages), 0, 'outsiders cannot read the chat');
select pg_temp.expect_error(format($$insert into group_messages (group_id, sender_id, body) values (%L, auth.uid(), 'hi')$$, :'gid'), 'outsiders cannot write in the chat');

-- Sharing a post into a group chat. Users 1 and 3 are in the Pals group; 4 is not.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into group_messages (group_id, sender_id, post_id, body)
  select :'gid', auth.uid(), id, 'You have to see this' from posts where author_id = '00000000-0000-0000-0000-000000000001' limit 1;
select pg_temp.expect_eq((select count(*) from group_messages m join posts p on p.id = m.post_id where m.group_id = :'gid'), 1, 'a member shares a post into the group');
select pg_temp.expect_eq((select count(*) from group_messages where post_id is not null and title_id is not null), 1, 'a post shared to a group brings its show');
select pg_temp.expect_error(format($$insert into group_messages (group_id, sender_id, post_id) values (%L, auth.uid(), '20000000-0000-0000-0000-000000000004')$$, :'gid'), 'you cannot share a post you cannot see into a group');
select pg_temp.expect_error(format($$insert into group_messages (group_id, sender_id) values (%L, auth.uid())$$, :'gid'), 'a group message still needs text, a show or a post');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.expect_eq((select count(*) from group_messages m join posts p on p.id = m.post_id), 1, 'other members get the shared post');
reset role;

-- Sports: following teams from any league.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into team_follows (user_id, team_external_id, name, league_name) values (auth.uid(), '133775', 'Olympiacos', 'Greek Superleague');
select pg_temp.expect_eq((select count(*) from team_follows), 1, 'follow a team from any league');
select pg_temp.expect_error($$insert into team_follows (user_id, team_external_id, name) values ('00000000-0000-0000-0000-000000000001', '1', 'X')$$, 'cannot follow for someone else');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from team_follows), 0, 'follows are private');
reset role;

-- TV: sign-in codes are server-only; casts are private.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_error($$select * from tv_links$$, 'apps cannot read TV sign-in codes');
select pg_temp.expect_error($$insert into tv_links (code, secret_hash) values ('ABCDEFGH', 'x')$$, 'apps cannot make TV sign-in codes');
insert into tv_casts (user_id, kind, external_id, name) values (auth.uid(), 'show', '42', 'The World at War');
select pg_temp.expect_eq((select count(*) from tv_casts), 1, 'send a show to your TV');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from tv_casts), 0, 'no one else sees what you sent to your TV');
select pg_temp.expect_error($$insert into tv_casts (user_id, kind, external_id, name) values ('00000000-0000-0000-0000-000000000003', 'show', '1', 'x')$$, 'cannot send to someone else''s TV');
reset role;
-- Comments on posts. User 1's post is visible to 1 and friend 3, not to stranger 4.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into post_comments (post_id, author_id, body) select id, auth.uid(), 'My own post, my own comment' from posts where author_id = auth.uid();
select pg_temp.expect_eq((select count(*) from post_comments), 1, 'you can comment on your own post');
select pg_temp.expect_error($$insert into post_comments (post_id, author_id, body) select id, auth.uid(), '   ' from posts where author_id = auth.uid()$$, 'a comment cannot be blank');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into post_comments (post_id, author_id, body) select id, auth.uid(), 'Great pick' from posts where author_id = '00000000-0000-0000-0000-000000000001';
select pg_temp.expect_eq((select count(*) from post_comments), 2, 'friends comment and see all comments on the post');
select pg_temp.expect_error($$insert into post_comments (post_id, author_id, body) select id, '00000000-0000-0000-0000-000000000001', 'x' from posts$$, 'cannot comment as someone else');
delete from post_comments where author_id = '00000000-0000-0000-0000-000000000001';
select pg_temp.expect_eq((select count(*) from post_comments), 2, 'cannot delete someone else''s comment on their post');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from post_comments), 0, 'strangers see no comments');
select pg_temp.expect_error($$insert into post_comments (post_id, author_id, body) values ((select id from posts limit 1), auth.uid(), 'x')$$, 'strangers cannot comment');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
delete from post_comments where author_id = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from post_comments), 1, 'the post''s author can remove comments on it');
reset role;

-- Owner back office. User 1 is the owner; user 2 is not.
insert into app_owners (user_id) values ('00000000-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into income (category, amount, payer) values ('Sponsorships', 250, 'Test sponsor');
insert into expenses (category, vendor, amount) values ('AI tools', 'Anthropic', 20);
select pg_temp.expect_eq((select count(*) from income) + (select count(*) from expenses), 2, 'the owner adds and sees income and expenses');
select pg_temp.expect_eq((select (owner_stats() ->> 'people')::bigint), (select count(*) from profiles), 'the owner sees sign-up counts');
select pg_temp.expect_eq((select jsonb_array_length(owner_stats() -> 'by_user')), (select count(*) - 1 from profiles), 'the by-person table lists everyone but the owner');
select pg_temp.expect_eq((select count(*) from jsonb_array_elements(owner_stats() -> 'latest') e where e ->> 'kind' = 'Posted'), (select count(*) from posts where author_id <> auth.uid()), 'latest activity leaves out the owner''s own posts');
select pg_temp.expect_eq((select count(*) from jsonb_array_elements(owner_stats() -> 'usage') u where u ->> 'kind' = 'Made a Watch row'), 0, 'usage leaves out the owner''s own Watch rows');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.expect_eq((select count(*) from income) + (select count(*) from expenses), 0, 'others see no income or expenses');
select pg_temp.expect_error($$insert into expenses (category, amount) values ('Other', 1)$$, 'others cannot add expenses');
select pg_temp.expect_error($$select owner_stats()$$, 'others cannot read app numbers');
select pg_temp.expect_error($$insert into app_owners (user_id) values (auth.uid())$$, 'nobody can make themselves the owner');
select pg_temp.expect_eq(is_owner()::int, 0, 'others are not the owner');
reset role;
set role anon;
select pg_temp.expect_error($$select * from income$$, 'signed-out visitors cannot read income');
reset role;

-- Report and block. User 6 asks user 5 to be friends and posts publicly.
insert into auth.users values ('00000000-0000-0000-0000-000000000005'), ('00000000-0000-0000-0000-000000000006');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000005');
insert into posts (id, author_id, title_id, watching, visibility, body) values ('20000000-0000-0000-0000-000000000004', auth.uid(), '10000000-0000-0000-0000-000000000001', true, 'public', 'rude words');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select pg_temp.expect_eq((select count(*) from posts where id = '20000000-0000-0000-0000-000000000004'), 1, 'a public post is visible before blocking');
insert into reports (reporter_id, target_kind, target_id, reason) values (auth.uid(), 'post', '20000000-0000-0000-0000-000000000004', 'Harassment');
insert into reports (reporter_id, target_kind, target_id, reason) values (auth.uid(), 'comment', gen_random_uuid()::text, 'Spam');
select pg_temp.expect_error($$insert into reports (reporter_id, target_kind, target_id, reason) values ('00000000-0000-0000-0000-000000000006', 'post', 'x', 'y')$$, 'you can only report as yourself');
select pg_temp.expect_eq((select count(*) from reports), 0, 'people cannot read reports');
select block_user('00000000-0000-0000-0000-000000000006');
select pg_temp.expect_eq((select count(*) from friendships where requester_id = '00000000-0000-0000-0000-000000000006'), 0, 'blocking removes their friend request');
select pg_temp.expect_eq((select count(*) from posts where author_id = '00000000-0000-0000-0000-000000000006'), 0, 'blocking hides their posts');
select pg_temp.expect_eq((select count(*) from blocks), 1, 'you see who you blocked');
select pg_temp.expect_error($$select block_user(auth.uid())$$, 'you cannot block yourself');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select pg_temp.expect_error($$insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000005')$$, 'a blocked person cannot ask again');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
delete from blocks where blocked_id = '00000000-0000-0000-0000-000000000006';
select pg_temp.expect_eq((select count(*) from posts where author_id = '00000000-0000-0000-0000-000000000006'), 1, 'unblocking shows their posts again');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.expect_error($$select * from owner_reports()$$, 'others cannot read reports');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.expect_eq((select count(*) from owner_reports() where target_kind = 'post' and content like '%rude words%'), 1, 'the owner sees the reported post');
select owner_resolve_report((select id from owner_reports() where target_kind = 'post'), 'remove');
select pg_temp.expect_eq((select count(*) from owner_reports()), 1, 'acting on a report closes it');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select pg_temp.expect_eq((select count(*) from posts where author_id = '00000000-0000-0000-0000-000000000006'), 0, 'a removed post is hidden');
reset role;

-- Direct messages. Users 1 and 3 are friends; 4 is a stranger to both.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into direct_messages (sender_id, recipient_id, body) values (auth.uid(), '00000000-0000-0000-0000-000000000001', 'Have you seen this?');
insert into direct_messages (sender_id, recipient_id, post_id)
  select auth.uid(), '00000000-0000-0000-0000-000000000001', id from posts where author_id = '00000000-0000-0000-0000-000000000001' limit 1;
select pg_temp.expect_eq((select count(*) from direct_messages), 2, 'the sender sees what they sent');
select pg_temp.expect_error($$insert into direct_messages (sender_id, recipient_id, body) values (auth.uid(), '00000000-0000-0000-0000-000000000004', 'hi')$$, 'you can only message friends');
select pg_temp.expect_error($$insert into direct_messages (sender_id, recipient_id, body) values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'hi')$$, 'you cannot message as someone else');
select pg_temp.expect_error($$insert into direct_messages (sender_id, recipient_id, body) values (auth.uid(), '00000000-0000-0000-0000-000000000001', '  ')$$, 'a message needs text, a show or a post');
select pg_temp.expect_error($$insert into direct_messages (sender_id, recipient_id, post_id) values (auth.uid(), '00000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004')$$, 'you cannot send a post you cannot see');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from direct_messages), 0, 'strangers see no messages');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.expect_eq((select count(*) from direct_messages where read_at is null), 2, 'the friend gets both, unread');
select pg_temp.expect_eq((select count(*) from direct_messages m join posts p on p.id = m.post_id), 1, 'the shared post comes along');
select pg_temp.expect_eq((select count(*) from direct_messages where title_id is not null), 1, 'a shared post brings its show');
update direct_messages set body = 'changed';
select pg_temp.expect_eq((select count(*) from direct_messages where body = 'changed'), 0, 'messages cannot be edited directly');
select mark_messages_read('00000000-0000-0000-0000-000000000003');
select pg_temp.expect_eq((select count(*) from direct_messages where read_at is null), 0, 'opening the chat marks it read');
delete from direct_messages where sender_id <> auth.uid();
select pg_temp.expect_eq((select count(*) from direct_messages), 2, 'you cannot delete messages sent to you');
insert into reports (reporter_id, target_kind, target_id, reason)
  select auth.uid(), 'message', id::text, 'Spam' from direct_messages where body = 'Have you seen this?';
select pg_temp.expect_eq((select count(*) from owner_reports() where target_kind = 'message' and content like '%seen this%'), 1, 'the owner sees the reported message');
select owner_resolve_report((select id from owner_reports() where target_kind = 'message'), 'remove');
select pg_temp.expect_eq((select count(*) from direct_messages), 1, 'a removed message is hidden');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from direct_messages), 1, 'a removed message is hidden from the sender too');
-- User 3 passes user 1's friends-only post to their friend 4, who isn't friends with 1.
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000004');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select accept_friend('00000000-0000-0000-0000-000000000003');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into direct_messages (sender_id, recipient_id, post_id)
  select auth.uid(), '00000000-0000-0000-0000-000000000004', id from posts where author_id = '00000000-0000-0000-0000-000000000001' limit 1;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from direct_messages where title_id is not null and post_id is not null), 1, 'the friend gets the show from a friends-only post');
select pg_temp.expect_eq((select count(*) from direct_messages m join posts p on p.id = m.post_id), 0, 'but not the friends-only post itself, or who wrote it');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select block_user('00000000-0000-0000-0000-000000000003');
select pg_temp.expect_eq((select count(*) from direct_messages), 0, 'blocking hides the conversation');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from direct_messages where recipient_id = '00000000-0000-0000-0000-000000000001'), 0, 'the blocked person no longer sees it either');
select pg_temp.expect_error($$insert into direct_messages (sender_id, recipient_id, body) values (auth.uid(), '00000000-0000-0000-0000-000000000001', 'hello?')$$, 'a blocked person cannot message');
reset role;

-- Notification settings, and message emails only after 30 minutes unread.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
insert into notification_settings (user_id) values (auth.uid());
update notification_settings set email_groups = false;
select pg_temp.expect_eq((select count(*) from notification_settings where not email_groups), 1, 'you can change your own notification settings');
select pg_temp.expect_error($$insert into notification_settings (user_id) values ('00000000-0000-0000-0000-000000000003')$$, 'you cannot change someone else''s settings');
select pg_temp.expect_error($$select * from message_email_log$$, 'the email log is server only');
select pg_temp.expect_error($$select * from claim_message_emails()$$, 'the app cannot send message emails');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from notification_settings), 0, 'nobody sees anyone else''s settings');
reset role;
-- From here on as the server (the message-emails function).
select pg_temp.expect_eq((select count(*) from claim_message_emails()), 0, 'a new message does not email right away');
update direct_messages set created_at = now() - interval '40 minutes' where recipient_id = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from claim_message_emails() where recipient_id = '00000000-0000-0000-0000-000000000004'), 1, 'a message unread for 30 minutes emails');
select pg_temp.expect_eq((select count(*) from claim_message_emails()), 0, 'and only once');
insert into direct_messages (sender_id, recipient_id, body, created_at) values ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004', 'still there?', now() - interval '35 minutes');
update message_email_log set emailed_at = now() - interval '38 minutes';
select pg_temp.expect_eq((select count(*) from claim_message_emails()), 0, 'no second email until they open the chat');
update direct_messages set read_at = now() where recipient_id = '00000000-0000-0000-0000-000000000004';
insert into direct_messages (sender_id, recipient_id, body, created_at) values ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004', 'new one', now() - interval '35 minutes');
select pg_temp.expect_eq((select count(*) from claim_message_emails() where last_body = 'new one'), 1, 'after they open it, the next unread message can email again');
update direct_messages set read_at = now() where recipient_id = '00000000-0000-0000-0000-000000000004';
update message_email_log set emailed_at = now() - interval '1 hour';
insert into direct_messages (sender_id, recipient_id, body, created_at) values ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004', 'and another', now() - interval '40 minutes');
insert into direct_messages (sender_id, recipient_id, body, created_at) values ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000003', 'on it', now() - interval '20 minutes');
select pg_temp.expect_eq((select count(*) from claim_message_emails() where recipient_id = '00000000-0000-0000-0000-000000000004'), 0, 'replying counts as seeing it');
delete from direct_messages where body = 'on it';
update notification_settings set email_messages = false where user_id = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from claim_message_emails()), 0, 'no email when message emails are off');
update notification_settings set email_messages = true where user_id = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from claim_message_emails()), 1, 'and it emails once they turn them back on');
update direct_messages set read_at = now() where recipient_id = '00000000-0000-0000-0000-000000000004';
insert into direct_messages (sender_id, recipient_id, body, created_at) values ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004', 'old', now() - interval '3 days');
update message_email_log set emailed_at = now() - interval '4 days';
select pg_temp.expect_eq((select count(*) from claim_message_emails()), 0, 'messages from days ago never email');

-- Friends' loves in the feed: only friends who share them, never blocked people.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into library_entries (user_id, title_id, favorite, status) values (auth.uid(), '10000000-0000-0000-0000-000000000001', true, 'watched')
  on conflict (user_id, title_id) do update set favorite = true;
select pg_temp.expect_eq((select count(*) from library_entries where user_id = auth.uid() and loved_at is not null), 1, 'Loved it stamps when it was loved');
update library_entries set loved_at = now() - interval '30 days' where user_id = auth.uid();
select pg_temp.expect_eq((select count(*) from library_entries where user_id = auth.uid() and loved_at > now() - interval '1 day'), 1, 'the app cannot backdate a love');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from friend_loves()), 1, 'a friend sees what you loved');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select pg_temp.expect_eq((select count(*) from friend_loves() where user_id = '00000000-0000-0000-0000-000000000003'), 0, 'someone who is not your friend does not');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
update profiles set share_loves = false where id = auth.uid();
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from friend_loves()), 0, 'turning off Share what I love hides them');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
update profiles set share_loves = true where id = auth.uid();
insert into blocks values (auth.uid(), '00000000-0000-0000-0000-000000000004');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.expect_eq((select count(*) from friend_loves()), 0, 'a blocked friend does not see your loves');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
delete from blocks where blocked_id = '00000000-0000-0000-0000-000000000004';
update library_entries set favorite = false where user_id = auth.uid();
select pg_temp.expect_eq((select count(*) from library_entries where user_id = auth.uid() and loved_at is not null), 0, 'taking Loved it back clears it');
reset role;

-- People you may know.
insert into auth.users values
  ('00000000-0000-0000-0000-000000000011'), ('00000000-0000-0000-0000-000000000012'),
  ('00000000-0000-0000-0000-000000000013'), ('00000000-0000-0000-0000-000000000014'),
  ('00000000-0000-0000-0000-000000000015');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000011';
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000012');
insert into team_follows (user_id, team_external_id, name) values (auth.uid(), '133632', 'Olympiacos');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000012';
select accept_friend('00000000-0000-0000-0000-000000000011');
update profiles set display_name = 'Alex' where id = auth.uid();
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000013');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000013';
select accept_friend('00000000-0000-0000-0000-000000000012');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000014';
insert into team_follows (user_id, team_external_id, name) values (auth.uid(), '133632', 'Olympiacos');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000015';
insert into team_follows (user_id, team_external_id, name) values (auth.uid(), '133632', 'Olympiacos');
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000011');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000011';
select pg_temp.expect_eq((select mutual_friends from people_you_may_know() where user_id = '00000000-0000-0000-0000-000000000013'), 1, 'a friend of a friend is suggested');
select pg_temp.expect_eq((select shared_teams from people_you_may_know() where user_id = '00000000-0000-0000-0000-000000000014'), 1, 'someone who follows your team is suggested');
select pg_temp.expect_eq((select count(*) from people_you_may_know() where user_id in (auth.uid(), '00000000-0000-0000-0000-000000000012')), 0, 'never you or a friend');
select pg_temp.expect_eq((select count(*) from people_you_may_know() where user_id = '00000000-0000-0000-0000-000000000015'), 0, 'not someone with a request already');
select pg_temp.expect_eq((select count(*) from people_you_may_know() where user_id = '00000000-0000-0000-0000-000000000013' and mutual_name = 'Alex'), 1, 'names a mutual friend');
insert into friend_suggestion_hides (hidden_id) values ('00000000-0000-0000-0000-000000000014');
select pg_temp.expect_eq((select count(*) from people_you_may_know() where user_id = '00000000-0000-0000-0000-000000000014'), 0, 'hidden suggestions stay hidden');
select pg_temp.expect_error($$insert into friend_suggestion_hides (user_id, hidden_id) values ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000013')$$, 'cannot hide for someone else');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000013';
insert into blocks values (auth.uid(), '00000000-0000-0000-0000-000000000011');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000011';
select pg_temp.expect_eq((select count(*) from people_you_may_know() where user_id = '00000000-0000-0000-0000-000000000013'), 0, 'not someone who blocked you');
reset role;
set role anon;
select pg_temp.expect_error($$select * from people_you_may_know()$$, 'signed-out visitors get no suggestions');
reset role;

-- Phone notifications and the unread number on the app icon.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000011';
select register_push_token('ExponentPushToken[phone-a]');
select pg_temp.expect_error($$select * from push_tokens$$, 'nobody reads push tokens from the app');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000012';
select unregister_push_token('ExponentPushToken[phone-a]');
insert into direct_messages (sender_id, recipient_id, body) values (auth.uid(), '00000000-0000-0000-0000-000000000011', 'Watch this');
insert into direct_messages (sender_id, recipient_id, title_id) values (auth.uid(), '00000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000001');
reset role;
select pg_temp.expect_eq((select count(*) from push_tokens where user_id = '00000000-0000-0000-0000-000000000011'), 1, 'someone else cannot remove your push token');
select pg_temp.expect_eq(unread_total('00000000-0000-0000-0000-000000000011'), 2, 'the icon counts unread messages');
select pg_temp.expect_eq((select count(*) from direct_messages where recipient_id = '00000000-0000-0000-0000-000000000011'), 2, 'messages still send without a push service');
select pg_temp.expect_eq((select count(*) where push_preview(null, '10000000-0000-0000-0000-000000000001', null) = 'Sent you Test Show'), 1, 'a shared show reads as "Sent you" the show');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000011';
select mark_messages_read('00000000-0000-0000-0000-000000000012');
select pg_temp.expect_error($$select unread_total(auth.uid())$$, 'unread counts are server only');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000012';
select register_push_token('ExponentPushToken[phone-a]');
reset role;
select pg_temp.expect_eq(unread_total('00000000-0000-0000-0000-000000000011'), 0, 'reading the chat clears the count');
select pg_temp.expect_eq((select count(*) from push_tokens where token = 'ExponentPushToken[phone-a]' and user_id = '00000000-0000-0000-0000-000000000012'), 1, 'a phone goes to whoever signed in last');
set role anon;
select pg_temp.expect_error($$select register_push_token('ExponentPushToken[phone-b]')$$, 'signed-out visitors cannot save a push token');
reset role;

-- Profile pages.
insert into auth.users values
  ('00000000-0000-0000-0000-000000000021'), ('00000000-0000-0000-0000-000000000022'), ('00000000-0000-0000-0000-000000000023');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000021';
update profiles set bio = 'Docs and football', favorites = '[{"kind":"show","id":"1399","name":"A"}]' where id = auth.uid();
select pg_temp.expect_error($$update profiles set bio = repeat('x', 161) where id = auth.uid()$$, 'About you is at most 160 characters');
select pg_temp.expect_error($$update profiles set favorites = '[1,2,3,4,5,6,7]' where id = auth.uid()$$, 'at most six favorites');
select pg_temp.expect_error($$update profiles set favorites = '{"a":1}' where id = auth.uid()$$, 'favorites are a list');
update profiles set social_links = '{"instagram":"steve.tv","x":"steve_tv"}' where id = auth.uid();
select pg_temp.expect_error($$update profiles set social_links = '{"myspace":"steve"}' where id = auth.uid()$$, 'only the social sites the app knows');
select pg_temp.expect_error($$update profiles set social_links = '{"x":"https://evil.example"}' where id = auth.uid()$$, 'a username, never a link');
select pg_temp.expect_error($$update profiles set social_links = '{"x":["steve"]}' where id = auth.uid()$$, 'a username is text');
select pg_temp.expect_error($$update profiles set social_links = '[]' where id = auth.uid()$$, 'social accounts are an object');
insert into team_follows (user_id, team_external_id, name) values (auth.uid(), '133632', 'Olympiacos');
insert into library_entries (user_id, title_id, favorite) values (auth.uid(), '10000000-0000-0000-0000-000000000001', true);
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000022');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000022';
select accept_friend('00000000-0000-0000-0000-000000000021');
select pg_temp.expect_eq(jsonb_array_length(profile_page('00000000-0000-0000-0000-000000000021')->'teams'), 1, 'a friend sees your teams');
select pg_temp.expect_eq(jsonb_array_length(profile_page('00000000-0000-0000-0000-000000000021')->'loves'), 1, 'a friend sees what you loved');
select pg_temp.expect_eq((profile_page('00000000-0000-0000-0000-000000000021')->>'friends')::bigint, 1, 'the page counts friends');
select pg_temp.expect_eq((select count(*) from profiles where id = '00000000-0000-0000-0000-000000000021' and bio = 'Docs and football'), 1, 'anyone can read About you');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000023';
select pg_temp.expect_eq((select count(*) where profile_page('00000000-0000-0000-0000-000000000021')->'teams' = 'null'::jsonb), 1, 'someone who is not your friend does not see your teams');
select pg_temp.expect_eq((select count(*) where profile_page('00000000-0000-0000-0000-000000000021')->'loves' = 'null'::jsonb), 1, 'or your loves');
select pg_temp.expect_eq((select count(*) from team_follows where user_id = '00000000-0000-0000-0000-000000000021'), 0, 'team follows stay private');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000021';
update profiles set show_teams = false, share_loves = false where id = auth.uid();
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000022';
select pg_temp.expect_eq((select count(*) where profile_page('00000000-0000-0000-0000-000000000021')->'teams' = 'null'::jsonb), 1, 'Show my teams off hides them from friends');
select pg_temp.expect_eq((select count(*) where profile_page('00000000-0000-0000-0000-000000000021')->'loves' = 'null'::jsonb), 1, 'Share what I love off hides loves');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000021';
insert into blocks values (auth.uid(), '00000000-0000-0000-0000-000000000022');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000022';
select pg_temp.expect_eq((select count(*) where profile_page('00000000-0000-0000-0000-000000000021') is null), 1, 'a blocked person gets no profile page');
reset role;
set role anon;
select pg_temp.expect_error($$select profile_page('00000000-0000-0000-0000-000000000021')$$, 'signed-out visitors cannot open profile pages');
reset role;

-- Game reminders: your own only, and only the server marks them sent.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
-- Betting app: private to you.
insert into betting_prefs (user_id, sportsbook) values (auth.uid(), 'draftkings');
select pg_temp.expect_error($$insert into betting_prefs (user_id, sportsbook) values ('00000000-0000-0000-0000-000000000003', 'fanduel')$$, 'no betting app for someone else');
select pg_temp.expect_error($$update betting_prefs set sportsbook = 'Not A Slug!'$$, 'only plain betting app ids');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from betting_prefs), 0, 'betting apps are private');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into game_reminders (user_id, game_id, starts_at, minutes_before, game)
  values (auth.uid(), 'espn-1', now() + interval '10 minutes', 15, '{"homeTeamName":"A","awayTeamName":"B"}');
insert into game_reminders (user_id, game_id, starts_at, minutes_before, game)
  values (auth.uid(), 'espn-2', now() + interval '3 hours', 15, '{"homeTeamName":"C","awayTeamName":"D"}');
select pg_temp.expect_error($$insert into game_reminders (user_id, game_id, starts_at, game) values ('00000000-0000-0000-0000-000000000003', 'espn-1', now(), '{}')$$, 'no reminders for someone else');
select pg_temp.expect_error($$update game_reminders set sent_at = now()$$, 'the app cannot mark a reminder sent');
select pg_temp.expect_error($$insert into game_reminders (user_id, game_id, starts_at, minutes_before, game) values (auth.uid(), 'espn-3', now(), 7, '{}')$$, 'only the offered reminder times');
select pg_temp.expect_error($$select * from claim_game_reminders()$$, 'only the server claims reminders');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.expect_eq((select count(*) from game_reminders), 0, 'reminders are private');
reset role;
insert into push_tokens (token, user_id) values ('ExponentPushToken[test-1]', '00000000-0000-0000-0000-000000000001');
select pg_temp.expect_eq((select count(*) from claim_game_reminders()), 1, 'only the reminder that is due is claimed');
select pg_temp.expect_eq((select count(*) from claim_game_reminders()), 0, 'a reminder goes once');
select pg_temp.expect_eq((select count(*) from game_reminders where game_id = 'espn-1' and sent_at is not null), 1, 'claimed reminders are marked sent');
update game_reminders set starts_at = now() + interval '2 hours' where game_id = 'espn-1';
select pg_temp.expect_eq((select count(*) from game_reminders where game_id = 'espn-1' and sent_at is null), 1, 'a game that moves is reminded again');
update game_reminders set starts_at = now() - interval '2 hours' where game_id = 'espn-1';
select pg_temp.expect_eq((select count(*) from claim_game_reminders()), 0, 'a reminder long past is dropped, not sent');

-- Sports feed: sports posts are about a game or a team, never a show; shows posts never carry a game.
-- Fresh friends 31 and 32, and stranger 33.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-000000000031'), ('00000000-0000-0000-0000-000000000032'), ('00000000-0000-0000-0000-000000000033');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000031';
insert into friendships (requester_id, addressee_id) values (auth.uid(), '00000000-0000-0000-0000-000000000032');
insert into posts (author_id, topic, game, watching, body)
  values (auth.uid(), 'sports', '{"externalId":"espn-9","homeTeamName":"Olympiacos","awayTeamName":"PAOK"}', true, 'Who else is on this?');
insert into posts (author_id, topic, team, body) values (auth.uid(), 'sports', '{"externalId":"133","name":"Olympiacos"}', 'Big week');
select pg_temp.expect_error($$insert into posts (author_id, topic, body) values (auth.uid(), 'sports', 'just chatting')$$, 'a sports post needs a game or a team');
select pg_temp.expect_error($$insert into posts (author_id, topic, title_id, game) values (auth.uid(), 'sports', '10000000-0000-0000-0000-000000000001', '{"homeTeamName":"A","awayTeamName":"B"}')$$, 'a sports post cannot carry a show');
select pg_temp.expect_error($$insert into posts (author_id, topic, title_id, watching, game) values (auth.uid(), 'shows', '10000000-0000-0000-0000-000000000001', true, '{"homeTeamName":"A","awayTeamName":"B"}')$$, 'a shows post cannot carry a game');
select pg_temp.expect_error($$insert into posts (author_id, topic, watching) values (auth.uid(), 'shows', true)$$, 'a shows post needs a show');
select pg_temp.expect_error($$insert into posts (author_id, topic, game) values (auth.uid(), 'sports', '{"homeTeamName":"A"}')$$, 'a game needs both teams');
select pg_temp.expect_error($$insert into posts (author_id, topic, title_id, watching) values (auth.uid(), 'news', '10000000-0000-0000-0000-000000000001', true)$$, 'only shows and sports topics');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000032';
select accept_friend('00000000-0000-0000-0000-000000000031');
select pg_temp.expect_eq((select count(*) from posts where topic = 'sports' and author_id = '00000000-0000-0000-0000-000000000031'), 2, 'friends see sports posts');
insert into post_comments (post_id, author_id, body) select id, auth.uid(), 'Watching too!' from posts where topic = 'sports' and game is not null;
select pg_temp.expect_eq((select count(*) from post_comments c join posts p on p.id = c.post_id where p.topic = 'sports'), 1, 'friends discuss a game');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000033';
select pg_temp.expect_eq((select count(*) from posts where topic = 'sports'), 0, 'strangers see no friends-only sports posts');
reset role;

-- Group chats email like direct messages: once, after 30 minutes unread.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000031';
select pg_temp.expect_error($$select * from claim_group_emails()$$, 'the app cannot send group chat emails');
select pg_temp.expect_error($$select * from group_email_log$$, 'the group email log is server only');
reset role;
insert into groups (id, name, owner_id) values ('20000000-0000-0000-0000-000000000031', 'Sunday games', '00000000-0000-0000-0000-000000000031');
insert into group_members (group_id, user_id, last_read_at) values
  ('20000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', now() - interval '1 day'),
  ('20000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000032', now() - interval '1 day')
  on conflict do nothing;
insert into group_messages (group_id, sender_id, body) values ('20000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'kick-off at 4');
select pg_temp.expect_eq((select count(*) from claim_group_emails()), 0, 'a new group message does not email right away');
update group_messages set created_at = now() - interval '40 minutes' where group_id = '20000000-0000-0000-0000-000000000031';
select pg_temp.expect_eq((select count(*) from claim_group_emails() where user_id = '00000000-0000-0000-0000-000000000032' and group_name = 'Sunday games' and last_body = 'kick-off at 4'), 1, 'a group message unread for 30 minutes emails the others');
select pg_temp.expect_eq((select count(*) from claim_group_emails()), 0, 'and only once, never to the sender');
insert into group_messages (group_id, sender_id, body, created_at) values ('20000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'anyone?', now() - interval '35 minutes');
update group_email_log set emailed_at = now() - interval '38 minutes';
select pg_temp.expect_eq((select count(*) from claim_group_emails()), 0, 'no second group email until they open it');
update group_members set last_read_at = now() where user_id = '00000000-0000-0000-0000-000000000032' and group_id = '20000000-0000-0000-0000-000000000031';
insert into group_messages (group_id, sender_id, body, created_at) values ('20000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'later one', now() + interval '1 second');
update group_messages set created_at = now() - interval '35 minutes' where body = 'later one';
update group_members set last_read_at = now() - interval '36 minutes' where user_id = '00000000-0000-0000-0000-000000000032' and group_id = '20000000-0000-0000-0000-000000000031';
update group_email_log set emailed_at = now() - interval '37 minutes';
insert into group_messages (group_id, sender_id, body, created_at) values ('20000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000032', 'on my way', now() - interval '10 minutes');
select pg_temp.expect_eq((select count(*) from claim_group_emails()), 0, 'writing in the group counts as seeing it');
delete from group_messages where body = 'on my way';
insert into notification_settings (user_id, email_messages) values ('00000000-0000-0000-0000-000000000032', false)
  on conflict (user_id) do update set email_messages = false;
select pg_temp.expect_eq((select count(*) from claim_group_emails()), 0, 'no group email when message emails are off');
update notification_settings set email_messages = true where user_id = '00000000-0000-0000-0000-000000000032';
select pg_temp.expect_eq((select count(*) from claim_group_emails() where last_body = 'later one'), 1, 'and it emails once they turn them back on');

-- A friend request still goes through with the push trigger in place.
insert into friendships (requester_id, addressee_id) values ('00000000-0000-0000-0000-000000000033', '00000000-0000-0000-0000-000000000031');
select pg_temp.expect_eq((select count(*) from friendships where requester_id = '00000000-0000-0000-0000-000000000033' and status = 'pending'), 1, 'friend requests save with the push trigger');
select pg_temp.expect_eq((select count(*) from notification_settings where push_friend_requests), (select count(*) from notification_settings), 'friend request pushes are on by default');

-- Reactions on group chat messages. 31 and 32 are in Sunday games; 33 is not.
insert into group_messages (id, group_id, sender_id, body) values ('30000000-0000-0000-0000-000000000031', '20000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'What a goal');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000032';
insert into group_message_reactions (message_id, user_id, reaction) values ('30000000-0000-0000-0000-000000000031', auth.uid(), 'like');
insert into group_message_reactions (message_id, user_id, reaction) values ('30000000-0000-0000-0000-000000000031', auth.uid(), 'dislike')
  on conflict (message_id, user_id) do update set reaction = excluded.reaction;
select pg_temp.expect_eq((select count(*) from group_message_reactions where reaction = 'dislike'), 1, 'a new reaction replaces the old one');
select pg_temp.expect_eq((select count(*) from group_message_reactions), 1, 'one reaction per person per message');
select pg_temp.expect_error($$insert into group_message_reactions (message_id, user_id, reaction) values ('30000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000031', 'like')$$, 'you cannot react as someone else');
select pg_temp.expect_error($$update group_message_reactions set reaction = 'rude'$$, 'only the listed reactions');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000033';
select pg_temp.expect_eq((select count(*) from group_message_reactions), 0, 'outsiders cannot see reactions');
select pg_temp.expect_error($$insert into group_message_reactions (message_id, user_id, reaction) values ('30000000-0000-0000-0000-000000000031', auth.uid(), 'like')$$, 'outsiders cannot react');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000031';
select pg_temp.expect_eq((select count(*) from group_message_reactions), 1, 'the other members see the reaction');
update group_message_reactions set reaction = 'love';
delete from group_message_reactions;
select pg_temp.expect_eq((select count(*) from group_message_reactions where reaction = 'dislike'), 1, 'nobody can change or remove your reaction');
insert into blocks (blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-000000000032');
select pg_temp.expect_eq((select count(*) from group_message_reactions), 0, 'reactions from someone you blocked are hidden');
delete from blocks where blocked_id = '00000000-0000-0000-0000-000000000032';
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000032';
delete from group_message_reactions where user_id = auth.uid();
select pg_temp.expect_eq((select count(*) from group_message_reactions), 0, 'you can take your reaction back');
reset role;

-- Comments on your post email you, once, a couple of minutes later.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000031';
select pg_temp.expect_error($$select * from claim_comment_emails()$$, 'the app cannot send comment emails');
select pg_temp.expect_error($$update post_comments set notified_at = null$$, 'the app cannot reset comment bookkeeping');
reset role;
select id as cpost from posts where author_id = '00000000-0000-0000-0000-000000000031' and topic = 'sports' and game is not null limit 1 \gset
select pg_temp.expect_eq((select count(*) from claim_comment_emails() where post_id = :'cpost'), 0, 'comments from before this change never email');
insert into post_comments (post_id, author_id, body) values (:'cpost', '00000000-0000-0000-0000-000000000032', 'Great game');
select pg_temp.expect_eq((select count(*) from claim_comment_emails()), 0, 'a new comment waits a couple of minutes');
update post_comments set created_at = now() - interval '3 minutes' where body = 'Great game';
insert into post_comments (post_id, author_id, body, created_at) values (:'cpost', '00000000-0000-0000-0000-000000000032', 'Overtime!', now() - interval '150 seconds');
insert into post_comments (post_id, author_id, body, created_at) values (:'cpost', '00000000-0000-0000-0000-000000000031', 'Thanks', now() - interval '140 seconds');
select pg_temp.expect_eq((select count(*) from claim_comment_emails() where owner_id = '00000000-0000-0000-0000-000000000031' and comments = 2 and last_body = 'Overtime!' and post_label like '% v %'), 1, 'comments on one post share one email, without your own');
select pg_temp.expect_eq((select count(*) from claim_comment_emails()), 0, 'and each comment emails only once');
insert into notification_settings (user_id, email_comments) values ('00000000-0000-0000-0000-000000000031', false)
  on conflict (user_id) do update set email_comments = false;
insert into post_comments (post_id, author_id, body, created_at) values (:'cpost', '00000000-0000-0000-0000-000000000032', 'Muted?', now() - interval '3 minutes');
select pg_temp.expect_eq((select count(*) from claim_comment_emails()), 0, 'no comment email when comment emails are off');
update notification_settings set email_comments = true where user_id = '00000000-0000-0000-0000-000000000031';
select pg_temp.expect_eq((select count(*) from claim_comment_emails()), 0, 'and turning them back on does not email old comments');

\echo ALL ACCESS-RULE TESTS PASSED
