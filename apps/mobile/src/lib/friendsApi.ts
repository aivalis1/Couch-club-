import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuth } from './auth';
import { importTitle } from './boardApi';
import { toBoardTitle, type TitleRow } from './catalog';
import { popularInGroups } from './groupPopular';
import { groupLoves, type LoveGroup } from './loves';
import type { SharedPost } from './messagesApi';
import { withMyReaction, type MessageReaction, type ReactionKind } from './reactions';
import type { Fixture, Team } from './sportsApi';
import { requireSupabase, supabase } from './supabase';
import { fromBoardTitle, type PickTitle } from './watch';

export const TITLE_SELECT = 'titles ( id, kind, name, year, poster_path, backdrop_path, external_ids ( provider, external_id ) )';

export interface Person {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
}

interface ProfileRow {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
}

const toPerson = (p: ProfileRow): Person => ({
  id: p.id,
  name: p.display_name || (p.username ? `@${p.username}` : 'Couch Club member'),
  username: p.username,
  avatarUrl: p.avatar_url,
});

export async function people(ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const { data, error } = await requireSupabase().from('profiles').select('id, display_name, username, avatar_url').in('id', unique);
  if (error) throw error;
  return new Map((data as ProfileRow[]).map((p) => [p.id, toPerson(p)]));
}

export const pick = (row: TitleRow | null): PickTitle | undefined => (row ? fromBoardTitle(toBoardTitle(row)) : undefined);

export function useMe() {
  const { session } = useAuth();
  return session?.user.id;
}

// ---------- Friends ----------

export interface Friends {
  friends: Person[];
  incoming: Person[];
  sent: Person[];
}

export const friendsKey = ['friends'] as const;

export function useFriends() {
  const me = useMe();
  return useQuery({
    queryKey: [...friendsKey, me],
    enabled: !!supabase && !!me,
    queryFn: async (): Promise<Friends> => {
      const { data, error } = await requireSupabase().from('friendships').select('requester_id, addressee_id, status');
      if (error) throw error;
      const rows = data as { requester_id: string; addressee_id: string; status: string }[];
      const other = (r: (typeof rows)[number]) => (r.requester_id === me ? r.addressee_id : r.requester_id);
      const byId = await people(rows.map(other));
      const list = (f: (r: (typeof rows)[number]) => boolean) =>
        rows.filter(f).map((r) => byId.get(other(r))).filter((p): p is Person => !!p);
      return {
        friends: list((r) => r.status === 'accepted').sort((a, b) => a.name.localeCompare(b.name)),
        incoming: list((r) => r.status === 'pending' && r.addressee_id === me),
        sent: list((r) => r.status === 'pending' && r.requester_id === me),
      };
    },
  });
}

/** People search for Find friends: by name or @username. */
export function usePeopleSearch(query: string) {
  const me = useMe();
  const q = query.trim().replace(/^@/, '').replace(/[%_,()]/g, '');
  return useQuery({
    queryKey: ['people', q.toLowerCase()],
    enabled: !!supabase && q.length >= 2,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('profiles')
        .select('id, display_name, username, avatar_url')
        .or(`display_name.ilike.%${q}%,username.ilike.%${q}%`)
        .neq('id', me ?? '')
        .limit(25);
      if (error) throw error;
      return (data as ProfileRow[]).map(toPerson);
    },
  });
}

/** Newest people on Couch Club, to find without knowing their name. */
export function usePeopleSuggestions() {
  const me = useMe();
  return useQuery({
    queryKey: ['people-suggestions', me],
    enabled: !!supabase && !!me,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('profiles')
        .select('id, display_name, username, avatar_url')
        .neq('id', me ?? '')
        // Skip accounts that never set a name: they'd only show as "Couch Club member".
        .or('display_name.not.is.null,username.not.is.null')
        .order('created_at', { ascending: false })
        .limit(40);
      if (error) throw error;
      return (data as ProfileRow[]).map(toPerson);
    },
  });
}

// ---------- People you may know ----------

/** What the server says you have in common with someone (people_you_may_know). */
export interface InCommon {
  mutual_friends: number;
  mutual_name: string | null;
  shared_groups: number;
  group_name: string | null;
  shared_teams: number;
  team_name: string | null;
  shared_loves: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One short line on why someone is suggested: mutual friends first, then groups, teams and shows. */
export function suggestionReason(c: InCommon): string {
  if (c.mutual_friends > 0) {
    const first = c.mutual_name?.trim().split(/\s+/)[0];
    if (!first) return plural(c.mutual_friends, 'mutual friend');
    if (c.mutual_friends === 1) return `Friends with ${first}`;
    return `Friends with ${first} and ${plural(c.mutual_friends - 1, 'other')}`;
  }
  if (c.shared_groups > 0) return c.shared_groups === 1 && c.group_name ? `In ${c.group_name} with you` : `In ${plural(c.shared_groups, 'group')} with you`;
  if (c.shared_teams > 0) return c.shared_teams === 1 && c.team_name ? `Also follows ${c.team_name}` : `Follows ${c.shared_teams} of your teams`;
  if (c.shared_loves > 0) return c.shared_loves === 1 ? 'Loved a show you loved' : `Loved ${c.shared_loves} shows you loved`;
  return 'New on Couch Club';
}

export interface Suggestion {
  person: Person;
  reason: string;
}

export const suggestionsKey = ['friend-suggestions'] as const;

/** People you may know: friends of friends, people in your groups, fans of your teams, and people who love what you love. */
export function useFriendSuggestions() {
  const me = useMe();
  return useQuery({
    queryKey: [...suggestionsKey, me],
    enabled: !!supabase && !!me,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Suggestion[]> => {
      const { data, error } = await requireSupabase().rpc('people_you_may_know', { p_limit: 20 });
      if (error) throw error;
      const rows = (data ?? []) as (InCommon & { user_id: string })[];
      const byId = await people(rows.map((r) => r.user_id));
      return rows.flatMap((r) => {
        const person = byId.get(r.user_id);
        return person ? [{ person, reason: suggestionReason(r) }] : [];
      });
    },
  });
}

export const hiddenSuggestionsKey = ['friend-suggestion-hides'] as const;

/**
 * Everyone you tapped ✕ on. people_you_may_know() already leaves them out, but the
 * "New on Couch Club" fallback lists come straight from profiles, so they filter with this.
 */
export function useHiddenSuggestions() {
  const me = useMe();
  const query = useQuery({
    queryKey: [...hiddenSuggestionsKey, me],
    enabled: !!supabase && !!me,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await requireSupabase().from('friend_suggestion_hides').select('hidden_id');
      if (error) throw error;
      return (data ?? []).map((r: { hidden_id: string }) => r.hidden_id);
    },
  });
  return new Set(query.data ?? []);
}

/** Hide someone from People you may know for good. */
export function useHideSuggestion() {
  const queryClient = useQueryClient();
  const me = useMe();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from('friend_suggestion_hides').insert({ user_id: me, hidden_id: id });
      if (error && (error as { code?: string }).code !== '23505') throw error;
    },
    onMutate: (id: string) => {
      queryClient.setQueriesData<Suggestion[]>({ queryKey: suggestionsKey }, (old) => old?.filter((s) => s.person.id !== id));
      queryClient.setQueriesData<string[]>({ queryKey: hiddenSuggestionsKey }, (old) => (old?.includes(id) ? old : [...(old ?? []), id]));
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: suggestionsKey }),
        queryClient.invalidateQueries({ queryKey: hiddenSuggestionsKey }),
      ]),
  });
}

const friendActionKey = ['friend-action'] as const;

/**
 * Sends a friend request. Asking twice (a double tap) is fine, and if they
 * already asked you, it accepts theirs. True when a new request went out.
 */
export async function requestFriend(me: string, id: string): Promise<boolean> {
  const { error } = await requireSupabase().from('friendships').insert({ requester_id: me, addressee_id: id });
  if (!error) return true;
  if (error.code !== '23505') throw error;
  const accepted = await requireSupabase().rpc('accept_friend', { p_from: id });
  // P0002: nothing from them to accept, so you had already asked or are already friends.
  if (accepted.error && accepted.error.code !== 'P0002') throw accepted.error;
  return false;
}

export function useFriendActions() {
  const queryClient = useQueryClient();
  const me = useMe();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: friendsKey }),
      queryClient.invalidateQueries({ queryKey: feedKey }),
      queryClient.invalidateQueries({ queryKey: suggestionsKey }),
    ]);
  const db = () => requireSupabase();
  const check = async (op: PromiseLike<{ error: unknown }>) => {
    const { error } = await op;
    if (error) throw error;
  };
  // People whose Add or Accept is still saving, so their button can wait instead of taking a second tap.
  const saving = useMutationState({
    filters: { mutationKey: friendActionKey, status: 'pending' },
    select: (m) => m.state.variables as string,
  });
  return {
    isSaving: (id: string) => saving.includes(id),
    request: useMutation({
      mutationKey: friendActionKey,
      onSettled: refresh,
      mutationFn: async (id: string) => {
        if (!me) throw new Error('Sign in to add friends.');
        if (await requestFriend(me, id)) notify({ kind: 'friend', userId: id });
      },
    }),
    accept: useMutation({ mutationKey: friendActionKey, onSettled: refresh, mutationFn: (id: string) => check(db().rpc('accept_friend', { p_from: id })) }),
    /** Decline, cancel or unfriend: removes the friendship whichever way round it is. */
    remove: useMutation({
      onSettled: refresh,
      mutationFn: (id: string) =>
        check(db().from('friendships').delete().or(`and(requester_id.eq.${me},addressee_id.eq.${id}),and(requester_id.eq.${id},addressee_id.eq.${me})`)),
    }),
  };
}

/** Emails the person about it; never blocks or fails the action itself. */
function notify(body: { kind: 'group'; groupId: string; userId: string } | { kind: 'friend'; userId: string }) {
  if (!supabase) return;
  void supabase.functions.invoke('notify', { body }).catch(() => undefined);
}

// ---------- Feed ----------

/** A shared post as it comes back from the database. */
export interface SharedPostRow {
  id: string;
  author_id: string;
  topic?: string | null;
  game?: PostGame | null;
  team?: Team | null;
  watching: boolean;
  recommend: boolean;
  headline: string | null;
  body: string | null;
}

export function toSharedPost(r: SharedPostRow, author: Person): SharedPost {
  const sports = r.topic === 'sports';
  return {
    id: r.id,
    author,
    topic: sports ? 'sports' : 'shows',
    game: sports ? (r.game ?? undefined) : undefined,
    team: sports ? (r.team ?? undefined) : undefined,
    watching: r.watching,
    recommend: r.recommend,
    headline: r.headline,
    body: r.body,
  };
}


/** Which feed a post is in: shows and films, or sports (games and teams). */
export type PostTopic = 'shows' | 'sports';

/** A game kept on a sports post: the game card's own fields, so it draws without a lookup. */
export type PostGame = Fixture & { clock?: string; broadcasts?: string[]; leagueId?: string; sport?: string };

export interface Post {
  id: string;
  author: Person;
  mine: boolean;
  topic: PostTopic;
  /** The show or film (shows posts). */
  title?: PickTitle;
  /** The game (sports posts about a game). */
  game?: PostGame;
  /** The team (sports posts about a team). */
  team?: Team;
  watching: boolean;
  recommend: boolean;
  headline: string | null;
  body: string | null;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  comments: number;
  /** Everyone on Couch Club can see it, not just friends. */
  isPublic: boolean;
}

interface PostRow {
  id: string;
  author_id: string;
  visibility?: string;
  topic?: string | null;
  game?: PostGame | null;
  team?: Team | null;
  watching: boolean;
  recommend: boolean;
  headline: string | null;
  body: string | null;
  created_at: string;
  titles: TitleRow | null;
  post_likes: { user_id: string }[] | null;
  post_comments: { id: string }[] | null;
}

export const feedKey = ['feed'] as const;

const POST_SELECT = `id, author_id, visibility, topic, game, team, watching, recommend, headline, body, created_at, ${TITLE_SELECT}, post_likes ( user_id ), post_comments ( id )`;

async function toPosts(rows: PostRow[], me: string | undefined): Promise<Post[]> {
  const authors = await people(rows.map((r) => r.author_id));
  return rows.flatMap((r) => {
    const topic: PostTopic = r.topic === 'sports' ? 'sports' : 'shows';
    const title = pick(r.titles);
    const game = r.game ?? undefined;
    const team = r.team ?? undefined;
    const author = authors.get(r.author_id);
    if (!author || (topic === 'shows' ? !title : !game && !team)) return [];
    const likes = r.post_likes ?? [];
    return [{
      id: r.id,
      author,
      mine: r.author_id === me,
      topic,
      title: topic === 'shows' ? title : undefined,
      game: topic === 'sports' ? game : undefined,
      team: topic === 'sports' ? team : undefined,
      watching: r.watching,
      recommend: r.recommend,
      headline: r.headline,
      body: r.body,
      createdAt: r.created_at,
      likes: likes.length,
      likedByMe: likes.some((l) => l.user_id === me),
      comments: r.post_comments?.length ?? 0,
      isPublic: r.visibility === 'public',
    }];
  });
}

/** One person's posts, newest first. Row-level security decides which you can see. */
export function usePersonPosts(id: string | undefined) {
  const me = useMe();
  return useQuery({
    queryKey: [...feedKey, 'person', id, me],
    enabled: !!supabase && !!id && !!me,
    queryFn: async (): Promise<Post[]> => {
      const { data, error } = await requireSupabase()
        .from('posts')
        .select(POST_SELECT)
        .eq('author_id', id!)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return toPosts(data as unknown as PostRow[], me);
    },
  });
}

/** Your friends' posts and your own, newest first. Row-level security decides who sees what. */
export type FeedScope = 'friends' | 'everyone';

/** Which posts: shows and films, sports, or both mixed together. */
export type FeedTopic = PostTopic | 'all';

/**
 * The feed. Friends: your posts and your friends' (public or not).
 * Everyone: public posts from anyone on Couch Club.
 * Topic: the shows feed, the sports feed, or all of it.
 */
export function useFeed(scope: FeedScope = 'friends', topic: FeedTopic = 'all') {
  const me = useMe();
  const friends = useFriends();
  const friendIds = new Set((friends.data?.friends ?? []).map((f) => f.id));
  return useQuery({
    queryKey: [...feedKey, me, scope, topic, scope === 'friends' ? [...friendIds].sort().join(',') : ''],
    enabled: !!supabase && !!me && (scope === 'everyone' || friends.isSuccess),
    refetchInterval: 60_000,
    queryFn: async (): Promise<Post[]> => {
      let query = requireSupabase()
        .from('posts')
        .select(POST_SELECT)
        .order('created_at', { ascending: false })
        .limit(60);
      if (scope === 'everyone') query = query.eq('visibility', 'public');
      if (topic !== 'all') query = query.eq('topic', topic);
      const { data, error } = await query;
      if (error) throw error;
      const rows = (data as unknown as PostRow[]).filter((r) => scope === 'everyone' || r.author_id === me || friendIds.has(r.author_id));
      return toPosts(rows, me);
    },
  });
}

// ---------- Friends' loves ----------

/** Friends who tapped Loved it on one title lately, for a compact card in the feed. */
export type FriendLoves = LoveGroup<PickTitle, Person>;

/**
 * What friends loved in the last two weeks, one group per title. Only friends who
 * left "Share what I love" on; the server (friend_loves) decides, so a friend's
 * private marks never reach the app.
 */
export function useFriendLoves(enabled = true) {
  const me = useMe();
  return useQuery({
    queryKey: [...feedKey, 'loves', me],
    enabled: enabled && !!supabase && !!me,
    refetchInterval: 120_000,
    queryFn: async (): Promise<FriendLoves[]> => {
      const db = requireSupabase();
      const { data, error } = await db.rpc('friend_loves', { p_days: 14 });
      if (error) throw error;
      const rows = (data ?? []) as { user_id: string; title_id: string; loved_at: string }[];
      if (!rows.length) return [];
      const { data: titles, error: titlesError } = await db
        .from('titles')
        .select('id, kind, name, year, poster_path, backdrop_path, external_ids ( provider, external_id )')
        .in('id', [...new Set(rows.map((r) => r.title_id))]);
      if (titlesError) throw titlesError;
      const byId = new Map((titles as unknown as TitleRow[]).map((t) => [t.id, pick(t)]));
      const who = await people(rows.map((r) => r.user_id));
      return groupLoves(
        rows.flatMap((r) => {
          const title = byId.get(r.title_id);
          const person = who.get(r.user_id);
          return title && person ? [{ title, titleKey: r.title_id, person, lovedAt: r.loved_at }] : [];
        }),
      );
    },
  });
}

export interface ShareDraft {
  title: PickTitle;
  watching: boolean;
  recommend: boolean;
  headline: string;
  body: string;
  groupIds: string[];
  /** Friends to send it to, each in a one-to-one chat in Messages. */
  friendIds?: string[];
  /** Post for everyone on Couch Club, not just friends. */
  isPublic?: boolean;
}

/**
 * One way to share: a post on the feed (if watching or recommend is ticked), a
 * message in each picked group, and a message to each picked friend. When there
 * is a post, the messages carry it, so people see the full post card.
 */
export function useShare() {
  const queryClient = useQueryClient();
  const me = useMe();
  return useMutation({
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: feedKey }),
        queryClient.invalidateQueries({ queryKey: ['group-chat'] }),
        queryClient.invalidateQueries({ queryKey: groupsKey }),
        queryClient.invalidateQueries({ queryKey: ['messages'] }),
      ]),
    mutationFn: async (d: ShareDraft) => {
      if (!me) throw new Error('Sign in first');
      const titleId = await importTitle(d.title);
      const db = requireSupabase();
      const headline = d.headline.trim() || null;
      const body = d.body.trim() || null;
      let postId: string | null = null;
      if (d.watching || d.recommend) {
        const { data, error } = await db
          .from('posts')
          .insert({ author_id: me, title_id: titleId, watching: d.watching, recommend: d.recommend, headline, body, visibility: d.isPublic ? 'public' : 'friends' })
          .select('id')
          .single();
        if (error) throw error;
        postId = (data as { id: string }).id;
      }
      // With a post, the card already shows the title and text, so the message adds nothing more.
      const text = postId ? null : [headline, body].filter(Boolean).join('\n') || null;
      if (d.groupIds.length) {
        const { error } = await db.from('group_messages').insert(d.groupIds.map((g) => ({ group_id: g, sender_id: me, title_id: titleId, post_id: postId, body: text })));
        if (error) throw error;
      }
      const friendIds = d.friendIds ?? [];
      if (friendIds.length) {
        const { error } = await db.from('direct_messages').insert(friendIds.map((id) => ({ sender_id: me, recipient_id: id, title_id: titleId, post_id: postId, body: text })));
        if (error) throw error;
      }
    },
  });
}

export interface SportsShareDraft {
  /** A game, or a team, or both (a team's game). */
  game?: PostGame;
  team?: Team;
  watching: boolean;
  headline: string;
  body: string;
  isPublic?: boolean;
}

/** Keeps just what a game card needs, so the copy on the post stays small. */
export function gameCopy(g: PostGame): PostGame {
  const { externalId, homeTeamId, awayTeamId, homeTeamName, awayTeamName, homeBadge, awayBadge, startsAt, status, homeScore, awayScore, leagueName, venue, leagueId, sport } = g;
  return { externalId, homeTeamId, awayTeamId, homeTeamName, awayTeamName, homeBadge, awayBadge, startsAt, status, homeScore, awayScore, leagueName, venue, leagueId, sport };
}

export function teamCopy(t: Team): Team {
  const { externalId, name, shortName, badgeUrl, leagueName, sport } = t;
  return { externalId, name, shortName, badgeUrl, leagueName, sport };
}

/** A post on the sports feed: about a game (watching it, or talking about it) or a team. */
export function useShareSports() {
  const queryClient = useQueryClient();
  const me = useMe();
  return useMutation({
    onSettled: () => queryClient.invalidateQueries({ queryKey: feedKey }),
    mutationFn: async (d: SportsShareDraft) => {
      if (!me) throw new Error('Sign in first');
      if (!d.game && !d.team) throw new Error('Pick a game or a team first');
      const { error } = await requireSupabase()
        .from('posts')
        .insert({
          author_id: me,
          topic: 'sports',
          game: d.game ? gameCopy(d.game) : null,
          team: d.team ? teamCopy(d.team) : null,
          watching: !!d.game && d.watching,
          recommend: false,
          headline: d.headline.trim() || null,
          body: d.body.trim() || null,
          visibility: d.isPublic ? 'public' : 'friends',
        });
      if (error) throw error;
    },
  });
}

/** One line naming what a sports post is about: "Olympiacos v PAOK", or the team. */
export function sportsSubject(p: Pick<Post, 'game' | 'team'>): string {
  if (p.game) return `${p.game.homeTeamName} v ${p.game.awayTeamName}`;
  return p.team?.name ?? 'Sports';
}

export function usePostActions() {
  const queryClient = useQueryClient();
  const me = useMe();
  const refresh = () => queryClient.invalidateQueries({ queryKey: feedKey });
  return {
    toggleLike: useMutation({
      onSettled: refresh,
      mutationFn: async (post: Post) => {
        const db = requireSupabase().from('post_likes');
        const { error } = post.likedByMe ? await db.delete().eq('post_id', post.id).eq('user_id', me!) : await db.insert({ post_id: post.id, user_id: me });
        if (error) throw error;
      },
    }),
    remove: useMutation({
      onSettled: refresh,
      mutationFn: async (post: Post) => {
        const { error } = await requireSupabase().from('posts').delete().eq('id', post.id);
        if (error) throw error;
      },
    }),
  };
}

// ---------- Comments ----------

export interface Comment {
  id: string;
  author: Person;
  mine: boolean;
  body: string;
  createdAt: string;
}

const commentsKey = (postId: string | undefined) => ['post-comments', postId] as const;

/** A post's comments, oldest first, refreshed while the post is open. */
export function usePostComments(postId: string | undefined) {
  const me = useMe();
  return useQuery({
    queryKey: commentsKey(postId),
    enabled: !!supabase && !!postId,
    refetchInterval: 10_000,
    queryFn: async (): Promise<Comment[]> => {
      const { data, error } = await requireSupabase()
        .from('post_comments')
        .select('id, author_id, body, created_at')
        .eq('post_id', postId!)
        .order('created_at', { ascending: true })
        .limit(200);
      if (error) throw error;
      const rows = data as { id: string; author_id: string; body: string; created_at: string }[];
      const authors = await people(rows.map((r) => r.author_id));
      return rows.map((r) => ({
        id: r.id,
        author: authors.get(r.author_id) ?? { id: r.author_id, name: 'Friend', username: null, avatarUrl: null },
        mine: r.author_id === me,
        body: r.body,
        createdAt: r.created_at,
      }));
    },
  });
}

export function useCommentActions(postId: string) {
  const queryClient = useQueryClient();
  const me = useMe();
  const refresh = () =>
    Promise.all([queryClient.invalidateQueries({ queryKey: commentsKey(postId) }), queryClient.invalidateQueries({ queryKey: feedKey })]);
  return {
    add: useMutation({
      onSettled: refresh,
      mutationFn: async (body: string) => {
        if (!me) throw new Error('Sign in first');
        const text = body.trim();
        if (!text) return;
        const { error } = await requireSupabase().from('post_comments').insert({ post_id: postId, author_id: me, body: text.slice(0, 500) });
        if (error) throw error;
      },
    }),
    remove: useMutation({
      onSettled: refresh,
      mutationFn: async (commentId: string) => {
        const { error } = await requireSupabase().from('post_comments').delete().eq('id', commentId);
        if (error) throw error;
      },
    }),
  };
}

// ---------- Groups ----------

export interface Group {
  id: string;
  name: string;
  members: string[];
  ownerId: string;
}

export const groupsKey = ['groups'] as const;

export function useGroups() {
  const me = useMe();
  return useQuery({
    queryKey: [...groupsKey, me],
    enabled: !!supabase && !!me,
    queryFn: async (): Promise<Group[]> => {
      const { data, error } = await requireSupabase().from('groups').select('id, name, owner_id, created_at, group_members ( user_id )').order('created_at');
      if (error) throw error;
      return (data as { id: string; name: string; owner_id: string; group_members: { user_id: string }[] | null }[]).map((g) => ({
        id: g.id,
        name: g.name,
        ownerId: g.owner_id,
        members: (g.group_members ?? []).map((m) => m.user_id),
      }));
    },
  });
}

export function useGroupMembers(group: Group | undefined) {
  return useQuery({
    queryKey: ['group-members', group?.id, group?.members.join(',')],
    enabled: !!supabase && !!group,
    queryFn: async () => [...(await people(group!.members)).values()],
  });
}

export interface ChatMessage {
  id: string;
  sender: Person;
  mine: boolean;
  body: string | null;
  title?: PickTitle;
  /** A feed post someone shared into the group, when you're allowed to see it. */
  post?: SharedPost;
  reactions: MessageReaction[];
  createdAt: string;
}

/** A group's chat, oldest first, refreshed every few seconds while open. */
export function useGroupChat(groupId: string | undefined) {
  const me = useMe();
  return useQuery({
    queryKey: ['group-chat', groupId],
    enabled: !!supabase && !!groupId,
    refetchInterval: 4000,
    queryFn: async (): Promise<ChatMessage[]> => {
      const { data, error } = await requireSupabase()
        .from('group_messages')
        .select(`id, sender_id, body, created_at, ${TITLE_SELECT}, posts ( id, author_id, topic, game, team, watching, recommend, headline, body ), group_message_reactions ( user_id, reaction )`)
        .eq('group_id', groupId!)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      const rows = data as unknown as {
        id: string;
        sender_id: string;
        body: string | null;
        created_at: string;
        titles: TitleRow | null;
        posts: SharedPostRow | null;
        group_message_reactions: { user_id: string; reaction: ReactionKind }[] | null;
      }[];
      const senders = await people(
        rows.flatMap((r) => [r.sender_id, ...(r.posts ? [r.posts.author_id] : []), ...(r.group_message_reactions ?? []).map((x) => x.user_id)]),
      );
      const someone = (id: string): Person =>
        id === me ? { id, name: 'You', username: null, avatarUrl: null } : (senders.get(id) ?? { id, name: 'Couch Club member', username: null, avatarUrl: null });
      return rows
        .map((r) => ({
          id: r.id,
          sender: senders.get(r.sender_id) ?? { id: r.sender_id, name: 'Member', username: null, avatarUrl: null },
          mine: r.sender_id === me,
          body: r.body,
          title: pick(r.titles),
          post: r.posts ? toSharedPost(r.posts, someone(r.posts.author_id)) : undefined,
          reactions: (r.group_message_reactions ?? []).map((x) => ({ kind: x.reaction, userId: x.user_id, name: someone(x.user_id).name, mine: x.user_id === me })),
          createdAt: r.created_at,
        }))
        .reverse();
    },
  });
}

export function useGroupActions() {
  const queryClient = useQueryClient();
  const me = useMe();
  const refreshGroups = () => queryClient.invalidateQueries({ queryKey: groupsKey });
  const db = () => requireSupabase();
  return {
    create: useMutation({
      onSettled: refreshGroups,
      mutationFn: async ({ name, memberIds }: { name: string; memberIds: string[] }) => {
        const { data, error } = await db().rpc('create_group', { group_name: name.trim() });
        if (error) throw error;
        const gid = data as string;
        for (const id of memberIds) {
          const { error: addError } = await db().rpc('add_group_member', { p_group: gid, p_user: id });
          if (addError) throw addError;
          notify({ kind: 'group', groupId: gid, userId: id });
        }
        return gid;
      },
    }),
    addMember: useMutation({
      onSettled: refreshGroups,
      mutationFn: async ({ groupId, userId }: { groupId: string; userId: string }) => {
        const { error } = await db().rpc('add_group_member', { p_group: groupId, p_user: userId });
        if (error) throw error;
        notify({ kind: 'group', groupId, userId });
      },
    }),
    leave: useMutation({
      onSettled: refreshGroups,
      mutationFn: async (groupId: string) => {
        const { error } = await db().from('group_members').delete().eq('group_id', groupId).eq('user_id', me!);
        if (error) throw error;
      },
    }),
    send: useMutation({
      onSettled: (_d, _e, v) => queryClient.invalidateQueries({ queryKey: ['group-chat', v.groupId] }),
      mutationFn: async ({ groupId, body, title }: { groupId: string; body?: string; title?: PickTitle }) => {
        const titleId = title ? await importTitle(title) : null;
        const { error } = await db().from('group_messages').insert({ group_id: groupId, sender_id: me, body: body?.trim() || null, title_id: titleId });
        if (error) throw error;
      },
    }),
  };
}

const reactKey = ['group-react'] as const;

/** Puts your reaction on a group message, or takes it off (null). Shows at once, before it saves. */
export function useReactToMessage(groupId: string) {
  const queryClient = useQueryClient();
  const me = useMe();
  const chatKey = ['group-chat', groupId];
  return useMutation({
    mutationKey: reactKey,
    // One at a time, so quick taps save in the order they were made.
    scope: { id: 'group-react' },
    mutationFn: async ({ messageId, kind }: { messageId: string; kind: ReactionKind | null }) => {
      if (!me) throw new Error('Sign in to react.');
      const table = requireSupabase().from('group_message_reactions');
      const { error } = kind
        ? await table.upsert({ message_id: messageId, user_id: me, reaction: kind }, { onConflict: 'message_id,user_id' })
        : await table.delete().eq('message_id', messageId).eq('user_id', me);
      if (error) throw error;
    },
    onMutate: async ({ messageId, kind }) => {
      await queryClient.cancelQueries({ queryKey: chatKey });
      if (!me) return;
      queryClient.setQueryData<ChatMessage[]>(chatKey, (old) =>
        old?.map((m) => (m.id === messageId ? { ...m, reactions: withMyReaction(m.reactions, kind, me) } : m)),
      );
    },
    // Reload after the last tap has saved; reloading sooner would flash the older reaction.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: reactKey }) <= 1) return queryClient.invalidateQueries({ queryKey: chatKey });
    },
  });
}

/** "2m", "3h", "Tue" style times for the feed and chat. */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Unread chat messages from other people, per group, and in all. Checked every 20 seconds. */
export function useUnreadGroups() {
  const me = useMe();
  const query = useQuery({
    queryKey: ['group-unread', me],
    enabled: !!supabase && !!me,
    refetchInterval: 20000,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await requireSupabase().rpc('my_unread_groups');
      if (error) throw error;
      const out: Record<string, number> = {};
      for (const r of (data ?? []) as { group_id: string; unread: number }[]) out[r.group_id] = Number(r.unread);
      return out;
    },
  });
  const byGroup = query.data ?? {};
  const total = Object.values(byGroup).reduce((a, b) => a + b, 0);
  return { byGroup, total };
}

/** Marks a group's chat read while it is open, each time new messages load. */
export function useMarkGroupRead(groupId: string | undefined, latest: string | undefined) {
  const queryClient = useQueryClient();
  const me = useMe();
  useEffect(() => {
    if (!supabase || !groupId || !me) return;
    void requireSupabase()
      .rpc('mark_group_read', { p_group: groupId })
      .then(() => queryClient.invalidateQueries({ queryKey: ['group-unread'] }));
  }, [groupId, latest, me, queryClient]);
}

/**
 * What friends are watching and recommending on Couch Club, most friends first.
 * Built from their posts, since what they save is private to them.
 */
export function useFriendsTop() {
  const feed = useFeed('friends', 'shows');
  const counts = new Map<string, { title: PickTitle; people: Set<string>; latest: string }>();
  for (const p of feed.data ?? []) {
    if (p.mine || !p.title) continue;
    const key = `${p.title.kind}:${p.title.externalId}`;
    const entry = counts.get(key) ?? { title: p.title, people: new Set<string>(), latest: p.createdAt };
    entry.people.add(p.author.id);
    if (p.createdAt > entry.latest) entry.latest = p.createdAt;
    counts.set(key, entry);
  }
  const titles = [...counts.values()]
    .sort((a, b) => b.people.size - a.people.size || b.latest.localeCompare(a.latest))
    .slice(0, 20)
    .map((e) => e.title);
  return { ...feed, titles };
}

/** How far back Popular in your group chats looks. */
const GROUP_POPULAR_DAYS = 60;

/**
 * Shows and films people sent in your group chats lately, the ones most people
 * sent or liked first. Row-level security keeps it to groups you're in and
 * leaves out anyone you blocked.
 */
export function useGroupsTop() {
  const me = useMe();
  return useQuery({
    queryKey: ['groups-top', me],
    enabled: !!supabase && !!me,
    refetchInterval: 60_000,
    queryFn: async (): Promise<PickTitle[]> => {
      const { data, error } = await requireSupabase()
        .from('group_messages')
        .select(`sender_id, title_id, created_at, ${TITLE_SELECT}, group_message_reactions ( user_id, reaction )`)
        .not('title_id', 'is', null)
        .gte('created_at', new Date(Date.now() - GROUP_POPULAR_DAYS * 86_400_000).toISOString())
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) throw error;
      const rows = data as unknown as {
        sender_id: string;
        title_id: string;
        created_at: string;
        titles: TitleRow | null;
        group_message_reactions: { user_id: string; reaction: ReactionKind }[] | null;
      }[];
      return popularInGroups(
        rows.flatMap((r) => {
          const title = pick(r.titles);
          if (!title) return [];
          const reactions = (r.group_message_reactions ?? []).map((x) => ({ userId: x.user_id, kind: x.reaction }));
          return [{ title, titleKey: r.title_id, senderId: r.sender_id, createdAt: r.created_at, reactions }];
        }),
        me,
      );
    },
  });
}
