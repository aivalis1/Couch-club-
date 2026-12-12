import { groupLoves, lovesLead, mixFeed, type FeedItem } from '../loves';

const person = (id: string) => ({ id, name: id });
const row = (title: string, who: string, lovedAt: string) => ({ title, titleKey: title, person: person(who), lovedAt });

describe('groupLoves', () => {
  it('puts every friend who loved a title on one card, newest first', () => {
    const groups = groupLoves([
      row('Severance', 'Alex', '2026-12-10T10:00:00Z'),
      row('Shogun', 'Sam', '2026-12-11T10:00:00Z'),
      row('Severance', 'Jo', '2026-12-12T10:00:00Z'),
      row('Severance', 'Jo', '2026-12-09T10:00:00Z'),
    ]);
    expect(groups.map((g) => g.title)).toEqual(['Severance', 'Shogun']);
    expect(groups[0]!.people.map((p) => p.id)).toEqual(['Jo', 'Alex']);
    expect(groups[0]!.latest).toBe('2026-12-12T10:00:00Z');
  });
});

describe('lovesLead', () => {
  it('reads naturally', () => {
    expect(lovesLead(['Alex'])).toBe('Alex');
    expect(lovesLead(['Alex', 'Sam'])).toBe('Alex and Sam');
    expect(lovesLead(['Alex', 'Sam', 'Jo'])).toBe('Alex and 2 friends');
  });
});

describe('mixFeed', () => {
  type P = { id: string; createdAt: string };
  type G = { key: string; latest: string };
  const post = (id: string, createdAt: string): P => ({ id, createdAt });
  const group = (key: string, latest: string): G => ({ key, latest });
  const kinds = (items: FeedItem<P, G>[]) => items.map((i) => (i.kind === 'post' ? i.post.id : i.group.key));

  it('places like cards in time order between posts, never two in a row', () => {
    const posts = [post('p1', '2026-12-12T09:00:00Z'), post('p2', '2026-12-11T09:00:00Z'), post('p3', '2026-12-10T09:00:00Z'), post('p4', '2026-12-09T09:00:00Z')];
    const groups = [group('a', '2026-12-12T10:00:00Z'), group('b', '2026-12-12T08:00:00Z'), group('c', '2026-12-12T07:00:00Z')];
    expect(kinds(mixFeed(posts, groups))).toEqual(['a', 'p1', 'b', 'p2', 'c', 'p3', 'p4']);
  });

  it('caps how many like cards show', () => {
    const posts = Array.from({ length: 10 }, (_, i) => post(`p${i}`, `2026-12-0${9 - (i % 9)}T09:00:00Z`)).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const groups = Array.from({ length: 10 }, (_, i) => group(`g${i}`, '2026-12-12T10:00:00Z'));
    expect(mixFeed(posts, groups, 3).filter((i) => i.kind === 'loves')).toHaveLength(3);
  });

  it('shows likes on their own when friends have not posted', () => {
    expect(kinds(mixFeed([], [group('a', '2026-12-12T10:00:00Z'), group('b', '2026-12-11T10:00:00Z')]))).toEqual(['a', 'b']);
  });
});
