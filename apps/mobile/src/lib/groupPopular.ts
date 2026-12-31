import type { ReactionKind } from './reactions';

/** A show or film dropped in one of your group chats, with who sent it and who reacted. */
export interface GroupDrop<T> {
  title: T;
  titleKey: string;
  senderId: string;
  createdAt: string;
  reactions: { userId: string; kind: ReactionKind }[];
}

const GOOD: ReactionKind[] = ['like', 'love', 'laugh', 'wow'];

/**
 * What's popular in your group chats: the titles most people sent or reacted
 * well to, across all your groups, newest first when tied. Each person counts
 * once per title, and a thumbs down takes one off. A title only you had
 * anything to do with is left out, as it's no news to you.
 */
export function popularInGroups<T>(drops: GroupDrop<T>[], me: string | undefined, max = 20): T[] {
  const byTitle = new Map<string, { title: T; fans: Set<string>; against: Set<string>; latest: string }>();
  for (const d of drops) {
    const entry = byTitle.get(d.titleKey) ?? { title: d.title, fans: new Set<string>(), against: new Set<string>(), latest: d.createdAt };
    entry.fans.add(d.senderId);
    for (const r of d.reactions) {
      if (GOOD.includes(r.kind)) entry.fans.add(r.userId);
      else if (r.kind === 'dislike') entry.against.add(r.userId);
    }
    if (d.createdAt > entry.latest) entry.latest = d.createdAt;
    byTitle.set(d.titleKey, entry);
  }
  const score = (e: { fans: Set<string>; against: Set<string> }) => e.fans.size - e.against.size;
  return [...byTitle.values()]
    .filter((e) => [...e.fans].some((id) => id !== me))
    .sort((a, b) => score(b) - score(a) || b.latest.localeCompare(a.latest))
    .slice(0, max)
    .map((e) => e.title);
}
