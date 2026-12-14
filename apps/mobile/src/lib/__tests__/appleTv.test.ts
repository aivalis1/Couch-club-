import { pickAppleTvPage } from '../appleTv';

describe('Apple TV app page', () => {
  const found = [
    { title: 'Elf', url: 'https://tv.apple.com/us/movie/elf/umc.cmc.1', kind: 'movie' as const, year: 2003 },
    { title: 'Elf: Buddy’s Musical Christmas', url: 'https://tv.apple.com/us/movie/x/umc.cmc.2', kind: 'movie' as const, year: 2014 },
    { title: 'Friends', url: 'https://tv.apple.com/us/show/friends/umc.cmc.3', kind: 'show' as const, year: 1994 },
  ];
  it('matches the name, kind and year', () => {
    expect(pickAppleTvPage(found, 'Elf', 'movie', 2003)).toBe('https://tv.apple.com/us/movie/elf/umc.cmc.1');
    expect(pickAppleTvPage(found, 'Friends', 'show', 1994)).toBe('https://tv.apple.com/us/show/friends/umc.cmc.3');
  });
  it('gives nothing when unsure', () => {
    expect(pickAppleTvPage(found, 'Elf', 'movie', 1980)).toBeUndefined();
    expect(pickAppleTvPage(found, 'Elf', 'show')).toBeUndefined();
    expect(pickAppleTvPage(found, 'Nope', 'movie')).toBeUndefined();
  });
});
