import { popularInGroups, type GroupDrop } from '../groupPopular';

const drop = (title: string, senderId: string, day: number, reactions: GroupDrop<string>['reactions'] = []): GroupDrop<string> => ({
  title,
  titleKey: title,
  senderId,
  createdAt: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`,
  reactions,
});

describe('popularInGroups', () => {
  it('puts what most people sent or liked first, then the newest', () => {
    const drops = [
      drop('Old', 'alex', 1),
      drop('New', 'alex', 9),
      drop('Severance', 'alex', 2, [{ userId: 'me', kind: 'love' }]),
      drop('Severance', 'sam', 3),
    ];
    expect(popularInGroups(drops, 'me')).toEqual(['Severance', 'New', 'Old']);
  });

  it('counts each person once, however often they send or react', () => {
    const drops = [drop('Spam', 'alex', 5), drop('Spam', 'alex', 6, [{ userId: 'alex', kind: 'like' }]), drop('Liked', 'alex', 1, [{ userId: 'sam', kind: 'like' }])];
    expect(popularInGroups(drops, 'me')).toEqual(['Liked', 'Spam']);
  });

  it('moves a title down for a thumbs down, and ignores a sad face', () => {
    const drops = [drop('Disliked', 'alex', 9, [{ userId: 'sam', kind: 'dislike' }]), drop('Plain', 'alex', 1), drop('Sad', 'alex', 2, [{ userId: 'sam', kind: 'sad' }])];
    expect(popularInGroups(drops, 'me')).toEqual(['Sad', 'Plain', 'Disliked']);
  });

  it('leaves out what only you sent, until someone else likes it', () => {
    expect(popularInGroups([drop('Mine', 'me', 1)], 'me')).toEqual([]);
    expect(popularInGroups([drop('Mine', 'me', 1, [{ userId: 'sam', kind: 'dislike' }])], 'me')).toEqual([]);
    expect(popularInGroups([drop('Mine', 'me', 1, [{ userId: 'sam', kind: 'like' }])], 'me')).toEqual(['Mine']);
  });

  it('keeps to the limit', () => {
    expect(popularInGroups([drop('A', 'alex', 1), drop('B', 'alex', 2), drop('C', 'alex', 3)], 'me', 2)).toEqual(['C', 'B']);
  });
});
