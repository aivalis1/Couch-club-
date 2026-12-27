import { groupReactions, myReaction, withMyReaction, type MessageReaction } from '../reactions';

const sam: MessageReaction = { kind: 'laugh', userId: 'sam', name: 'Sam', mine: false };
const alex: MessageReaction = { kind: 'like', userId: 'alex', name: 'Alex', mine: false };

describe('message reactions', () => {
  it('adds, swaps and takes off your reaction, leaving others alone', () => {
    const liked = withMyReaction([sam, alex], 'like', 'me');
    expect(myReaction(liked)).toBe('like');
    const disliked = withMyReaction(liked, 'dislike', 'me');
    expect(disliked).toHaveLength(3);
    expect(myReaction(disliked)).toBe('dislike');
    expect(withMyReaction(disliked, null, 'me')).toEqual([sam, alex]);
  });

  it('counts each kind in the picker order, with you first', () => {
    const groups = groupReactions(withMyReaction([sam, alex], 'like', 'me'));
    expect(groups.map((g) => [g.kind, g.count, g.mine])).toEqual([
      ['like', 2, true],
      ['laugh', 1, false],
    ]);
    expect(groups[0].names).toEqual(['You', 'Alex']);
    expect(groupReactions([])).toEqual([]);
  });
});
