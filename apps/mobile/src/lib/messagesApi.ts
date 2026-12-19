import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { importTitle } from './boardApi';
import type { TitleRow } from './catalog';
import { TITLE_SELECT, gameCopy, groupsKey, people, pick, sportsSubject, teamCopy, toSharedPost, useMe, type Person, type PostGame, type PostTopic, type SharedPostRow } from './friendsApi';
import type { Team } from './sportsApi';
import { requireSupabase, supabase } from './supabase';
import type { PickTitle } from './watch';

/** A post someone passed on in a message, as far as the person reading can see it. */
export interface SharedPost {
  id: string;
  author: Person;
  topic?: PostTopic;
  game?: PostGame;
  team?: Team;
  watching: boolean;
  recommend: boolean;
  headline: string | null;
  body: string | null;
}

export interface DirectMessage {
  id: string;
  mine: boolean;
  /** The friend on the other side of the chat. */
  otherId: string;
  body: string | null;
  title?: PickTitle;
  /** The shared post, when you're allowed to see it. */
  post?: SharedPost;
  /** A game or a team sent on its own (or along with its post). */
  game?: PostGame;
  team?: Team;
  createdAt: string;
  read: boolean;
}

export interface Conversation {
  friend: Person;
  last: DirectMessage;
  unread: number;
}

interface MessageRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string | null;
  post_id: string | null;
  read_at: string | null;
  created_at: string;
  titles: TitleRow | null;
  posts: SharedPostRow | null;
  game: PostGame | null;
  team: Team | null;
}

const SELECT = `id, sender_id, recipient_id, body, post_id, read_at, created_at, game, team, ${TITLE_SELECT}, posts ( id, author_id, topic, game, team, watching, recommend, headline, body )`;

export const messagesKey = ['messages'] as const;

async function toMessages(rows: MessageRow[], me: string): Promise<{ messages: DirectMessage[]; people: Map<string, Person> }> {
  const byId = await people(rows.flatMap((r) => [r.sender_id, r.recipient_id, ...(r.posts ? [r.posts.author_id] : [])]).filter((id) => id !== me));
  const someone = (id: string): Person => byId.get(id) ?? { id, name: 'Couch Club member', username: null, avatarUrl: null };
  const messages = rows.map((r) => ({
    id: r.id,
    mine: r.sender_id === me,
    otherId: r.sender_id === me ? r.recipient_id : r.sender_id,
    body: r.body,
    title: pick(r.titles),
    post: r.posts
      ? toSharedPost(r.posts, r.posts.author_id === me ? { id: me, name: 'You', username: null, avatarUrl: null } : someone(r.posts.author_id))
      : undefined,
    game: r.game ?? undefined,
    team: r.team ?? undefined,
    createdAt: r.created_at,
    read: r.sender_id === me || !!r.read_at,
  }));
  return { messages, people: byId };
}

/** Your chats with friends, newest first, each with its last message and how many you haven't read. */
export function useConversations() {
  const me = useMe();
  return useQuery({
    queryKey: [...messagesKey, 'list', me],
    enabled: !!supabase && !!me,
    refetchInterval: 15_000,
    queryFn: async (): Promise<Conversation[]> => {
      const { data, error } = await requireSupabase().from('direct_messages').select(SELECT).order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      const { messages, people: byId } = await toMessages(data as unknown as MessageRow[], me!);
      const out = new Map<string, Conversation>();
      for (const m of messages) {
        const c = out.get(m.otherId) ?? { friend: byId.get(m.otherId) ?? { id: m.otherId, name: 'Couch Club member', username: null, avatarUrl: null }, last: m, unread: 0 };
        if (!m.read) c.unread += 1;
        out.set(m.otherId, c);
      }
      return [...out.values()];
    },
  });
}

/** One chat with a friend, oldest first, refreshed every few seconds while open. */
export function useChat(friendId: string | undefined) {
  const me = useMe();
  return useQuery({
    queryKey: [...messagesKey, 'chat', me, friendId],
    enabled: !!supabase && !!me && !!friendId,
    refetchInterval: 4000,
    queryFn: async (): Promise<DirectMessage[]> => {
      const { data, error } = await requireSupabase()
        .from('direct_messages')
        .select(SELECT)
        .or(`and(sender_id.eq.${me},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${me})`)
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) throw error;
      return (await toMessages(data as unknown as MessageRow[], me!)).messages.reverse();
    },
  });
}

/** How many messages are waiting for you, for the badge. Checked every 20 seconds. */
export function useUnreadMessages(): number {
  const me = useMe();
  const query = useQuery({
    queryKey: [...messagesKey, 'unread', me],
    enabled: !!supabase && !!me,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { count, error } = await requireSupabase()
        .from('direct_messages')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', me!)
        .is('read_at', null);
      if (error) throw error;
      return count ?? 0;
    },
  });
  return query.data ?? 0;
}

/** Marks a chat read while it's open, each time new messages arrive. */
export function useMarkChatRead(friendId: string | undefined, latest: string | undefined) {
  const queryClient = useQueryClient();
  const me = useMe();
  useEffect(() => {
    if (!supabase || !friendId || !me || !latest) return;
    void requireSupabase()
      .rpc('mark_messages_read', { p_from: friendId })
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: [...messagesKey, 'unread'] });
        void queryClient.invalidateQueries({ queryKey: [...messagesKey, 'list'] });
      });
  }, [friendId, latest, me, queryClient]);
}

export interface Outgoing {
  /** Friends, each in a one-to-one chat. */
  to: string[];
  /** Groups, into each group's chat. */
  groupIds?: string[];
  body?: string;
  title?: PickTitle;
  postId?: string;
  /** A game or a team, sent as it is (no post needed). */
  game?: PostGame;
  team?: Team;
}

export function useMessageActions() {
  const queryClient = useQueryClient();
  const me = useMe();
  const refresh = () => queryClient.invalidateQueries({ queryKey: messagesKey });
  return {
    /**
     * Sends the same message to each friend and each group picked. No email
     * goes out now: the server emails friends only if it's still unread 30
     * minutes later.
     */
    send: useMutation({
      onSettled: () =>
        Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: ['group-chat'] }), queryClient.invalidateQueries({ queryKey: groupsKey })]),
      mutationFn: async ({ to, groupIds = [], body, title, postId, game, team }: Outgoing) => {
        if (!me) throw new Error('Sign in first');
        const text = body?.trim() || null;
        if ((!to.length && !groupIds.length) || (!text && !title && !postId && !game && !team)) return;
        const sports = { game: game ? gameCopy(game) : null, team: team ? teamCopy(team) : null };
        const titleId = title ? await importTitle(title) : null;
        const db = requireSupabase();
        if (to.length) {
          const { error } = await db
            .from('direct_messages')
            .insert(to.map((id) => ({ sender_id: me, recipient_id: id, body: text, title_id: titleId, post_id: postId ?? null, ...sports })));
          if (error) throw error;
        }
        if (groupIds.length) {
          const { error } = await db
            .from('group_messages')
            .insert(groupIds.map((g) => ({ group_id: g, sender_id: me, body: text, title_id: titleId, post_id: postId ?? null, ...sports })));
          if (error) throw error;
        }
      },
    }),
    /** Unsend one of your own messages. */
    remove: useMutation({
      onSettled: refresh,
      mutationFn: async (id: string) => {
        const { error } = await requireSupabase().from('direct_messages').delete().eq('id', id);
        if (error) throw error;
      },
    }),
  };
}

/** What a message says, in one line, for the inbox. */
export function preview(m: DirectMessage): string {
  const who = m.mine ? 'You: ' : '';
  if (m.body) return who + m.body;
  if (m.post) return `${who}sent ${m.post.author.name}'s post about ${m.title?.name ?? 'a show'}`;
  if (m.title) return `${who}sent ${m.title.name}`;
  if (m.game || m.team) return `${who}sent ${sportsSubject({ game: m.game, team: m.team })}`;
  return `${who}sent a post`;
}
