import { useFeed, type Person } from './friendsApi';
import { refKey, type PickTitle } from './watch';
import { useRowPicks, useWatchRows } from './watchApi';

export interface Reel {
  title: PickTitle;
  /** Why it's here: the row it comes from, or who shared it. */
  why: string;
  friend?: Person;
  note?: string | null;
}

export type ReelMode = 'you' | 'friends';

/**
 * Reels: For you mixes picks from the first few Watch rows, one from each in
 * turn; Friends is the shows friends posted about, newest first. A title
 * shows up once.
 */
export function useReels(mode: ReelMode) {
  const watch = useWatchRows();
  const rows = watch.rows.filter((r) => r.seeds.length > 0);
  const a = useRowPicks(rows[0]);
  const b = useRowPicks(rows[1]);
  const c = useRowPicks(rows[2]);
  const feed = useFeed('friends', 'shows');

  const seen = new Set<string>();
  const once = (r: Reel) => {
    const key = refKey(r.title);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };

  if (mode === 'friends') {
    const reels = (feed.data ?? [])
      .flatMap((p) => (!p.mine && p.title ? [{ ...p, title: p.title }] : []))
      .map((p) => ({
        title: p.title,
        friend: p.author,
        note: p.headline || p.body,
        why: `${p.author.name} ${p.watching && p.recommend ? 'is watching and recommends this' : p.watching ? 'is watching this' : 'recommends this'}`,
      }))
      .filter(once);
    return { reels, loading: feed.isLoading };
  }

  const lists = [a.data, b.data, c.data].map((list, i) => (list ?? []).slice(0, 8).map((title) => ({ title, why: `From your ${rows[i]?.name} row` })));
  const reels: Reel[] = [];
  for (let i = 0; i < 8; i++) for (const list of lists) if (list[i] && once(list[i])) reels.push(list[i]);
  return { reels, loading: watch.isLoading || a.isLoading || b.isLoading || c.isLoading };
}

/** YouTube's embedded player, muted or not, playing a slice of the trailer on a loop. */
export function trailerSrc(key: string, muted: boolean) {
  const q = new URLSearchParams({
    autoplay: '1',
    mute: muted ? '1' : '0',
    playsinline: '1',
    controls: '0',
    rel: '0',
    modestbranding: '1',
    loop: '1',
    playlist: key,
    start: '8',
    end: '38',
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?${q}`;
}
