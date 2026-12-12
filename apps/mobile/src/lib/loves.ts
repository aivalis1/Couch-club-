/**
 * Friends' "Loved it" taps, shown lightly in the feed: one compact card per
 * title ("Alex and 2 friends loved Severance"), mixed in between real posts
 * so they never crowd them out.
 */

/** One friend's Loved it on one title. */
export interface LoveRow<T, P> {
  title: T;
  titleKey: string;
  person: P;
  lovedAt: string;
}

/** Every friend who loved one title, most recent first. */
export interface LoveGroup<T, P> {
  key: string;
  title: T;
  people: P[];
  /** When the most recent of them loved it. */
  latest: string;
}

/** Groups loves by title. Titles loved by more friends, then more recently, come first among ties in time. */
export function groupLoves<T, P extends { id: string }>(rows: LoveRow<T, P>[]): LoveGroup<T, P>[] {
  const byTitle = new Map<string, LoveGroup<T, P>>();
  const sorted = [...rows].sort((a, b) => b.lovedAt.localeCompare(a.lovedAt));
  for (const r of sorted) {
    const g = byTitle.get(r.titleKey) ?? { key: `loves:${r.titleKey}`, title: r.title, people: [], latest: r.lovedAt };
    if (!g.people.some((p) => p.id === r.person.id)) g.people.push(r.person);
    byTitle.set(r.titleKey, g);
  }
  return [...byTitle.values()].sort((a, b) => b.latest.localeCompare(a.latest) || b.people.length - a.people.length);
}

/** "Alex loved", "Alex and Sam loved", "Alex and 2 friends loved". */
export function lovesLead(names: string[]): string {
  const [first, second] = names;
  if (!first) return '';
  if (names.length === 1) return first;
  if (names.length === 2) return `${first} and ${second}`;
  return `${first} and ${names.length - 1} friends`;
}

export type FeedItem<Post, Group> = { kind: 'post'; post: Post } | { kind: 'loves'; group: Group };

/** How many like cards one load of the feed shows at most. */
export const MAX_LOVE_CARDS = 6;

/**
 * Puts like cards in time order between posts, but never two in a row and
 * never more than MAX_LOVE_CARDS, so posts stay the main thing. With few
 * posts, the rest of the like cards follow at the end.
 */
export function mixFeed<Post extends { createdAt: string }, Group extends { latest: string }>(
  posts: Post[],
  groups: Group[],
  max = MAX_LOVE_CARDS,
): FeedItem<Post, Group>[] {
  const out: FeedItem<Post, Group>[] = [];
  let g = 0;
  let shown = 0;
  for (const post of posts) {
    // At most one like card before each post, so two never sit together; older likes wait their turn.
    if (shown < max && g < groups.length && groups[g]!.latest >= post.createdAt) {
      out.push({ kind: 'loves', group: groups[g++]! });
      shown++;
    }
    out.push({ kind: 'post', post });
  }
  // Fewer than a handful of posts: show the remaining likes at the end so the feed isn't empty.
  const tail = posts.length < 4 ? max - shown : Math.min(1, max - shown);
  for (let i = 0; i < tail && g < groups.length; i++) out.push({ kind: 'loves', group: groups[g++]! });
  return out;
}
