import { moodFirst, moodLabel } from '../search';

describe('moodFirst', () => {
  it('puts a genre search like murder mystery first', () => {
    expect(moodFirst('murder mystery', { understood: ['Mystery', 'murder'] }, [{ name: 'Murder Mystery' }])).toBe(true);
  });
  it('keeps a title name on top when no genre was named', () => {
    expect(moodFirst('breaking bad', { understood: ['bad'] }, [{ name: 'Breaking Bad' }])).toBe(false);
    expect(moodFirst('the office', { understood: ['office'] }, [{ name: 'The Office (US)' }])).toBe(false);
  });
  it('puts a keyword search first when no title matches it', () => {
    expect(moodFirst('time travel', { understood: ['time travel'] }, [{ name: 'About Time' }])).toBe(true);
  });
  it('never puts an empty mood first', () => {
    expect(moodFirst('dune', { understood: [] }, [])).toBe(false);
  });
});

test('moodLabel joins what was understood', () => {
  expect(moodLabel(['Mystery', 'murder'])).toBe('Mystery · murder');
});
