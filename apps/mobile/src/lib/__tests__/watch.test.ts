import type { Category } from '../board';
import { bestWatchOption, watchOptions, fromBoardTitle, rowWhy, serviceFor, serviceNames, toWatchRows, watchUrls } from '../watch';

const board: Category[] = [
  {
    id: 'b',
    name: 'Comfort',
    position: 1,
    shelves: [{ id: 's3', name: 'Sitcoms', position: 0, items: [{ id: 't9', name: 'Parks and Recreation', kind: 'show', externalId: '8592' }] }],
  },
  {
    id: 'a',
    name: 'Nerdy docs',
    position: 0,
    shelves: [
      { id: 's1', name: 'Architecture', position: 1, items: [] },
      {
        id: 's0',
        name: 'WW2 docs',
        position: 0,
        items: [
          { id: 't1', name: 'The World at War', kind: 'show', year: 1973, externalId: '1', posterPath: '/w.jpg' },
          { id: 't2', name: 'Not from TMDB', kind: 'show' },
        ],
      },
    ],
  },
];

describe('toWatchRows', () => {
  const rows = toWatchRows(board);
  it('lists every shelf as a row, in category then shelf order, empty rows included', () => {
    expect(rows.map((r) => r.id)).toEqual(['s0', 's1', 's3']);
    expect(rows[0].categoryName).toBe('Nerdy docs');
  });
  it('learns only from titles it can ask TMDB about', () => {
    expect(rows[0].seeds).toEqual([{ kind: 'show', externalId: '1', name: 'The World at War', year: 1973, posterPath: '/w.jpg' }]);
  });
  it('skips sports titles', () => {
    expect(fromBoardTitle({ id: 'x', name: 'Game', kind: 'sport', externalId: '5' })).toBeUndefined();
  });
});

describe('rowWhy', () => {
  it('names up to two loved titles', () => {
    expect(rowWhy([])).toMatch(/Tell this row/);
    expect(rowWhy([{ name: 'A' }])).toBe('Because you loved A');
    expect(rowWhy([{ name: 'A' }, { name: 'B' }])).toBe('Because you loved A and B');
    expect(rowWhy([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }])).toBe('Because you loved A, B and 2 more');
  });
});

describe('services', () => {
  it('recognises the names TMDB uses', () => {
    expect(serviceFor('Amazon Prime Video')?.id).toBe('prime');
    expect(serviceFor('Max Amazon Channel')?.id).toBe('max');
    expect(serviceFor('Disney Plus')?.id).toBe('disney');
    expect(serviceFor('Apple TV Plus')?.id).toBe('apple');
    expect(serviceFor('Apple TV')?.id).toBe('apple');
    expect(serviceFor('Peacock Premium')?.id).toBe('peacock');
    expect(serviceFor('Paramount+ with Showtime')?.id).toBe('paramount');
    expect(serviceFor('Kanopy')).toBeUndefined();
  });

  it('puts a service you have first', () => {
    const offers = [
      { service: 'Hulu', offer: 'subscription' as const },
      { service: 'Netflix', offer: 'subscription' as const },
      { service: 'Apple TV', offer: 'rent' as const },
    ];
    expect(bestWatchOption(offers, ['netflix'])).toEqual({ label: 'Watch on Netflix', mine: true, serviceId: 'netflix', provider: 'Netflix' });
    expect(bestWatchOption(offers, [])).toEqual({ label: 'On Hulu', mine: false, serviceId: 'hulu', provider: 'Hulu' });
    expect(bestWatchOption([{ service: 'Tubi TV', offer: 'free' }, ...offers], [])).toEqual({ label: 'Free on Tubi', mine: false, serviceId: 'tubi', provider: 'Tubi TV' });
    expect(bestWatchOption([{ service: 'Apple TV', offer: 'buy' }], [])).toEqual({ label: 'Rent or buy', mine: false });
    // Fubo's website is only its home page, so its app opens first, on a phone and a TV.
    expect(watchUrls({ label: 'On Fubo', mine: false, serviceId: 'fubo', provider: 'fuboTV' }, 'Elf')).toEqual(['fubotv://', 'https://www.fubo.tv/']);
    expect(watchUrls({ label: 'On Fubo', mine: false, serviceId: 'fubo', provider: 'fuboTV' }, 'Elf', undefined, true)).toEqual(['fubotv://', 'https://www.fubo.tv/']);
    // A service whose web link searches keeps it first on an Apple TV, its app last.
    expect(watchUrls({ label: 'On Hulu', mine: false, serviceId: 'hulu' }, 'Elf', undefined, true)).toEqual(['https://www.hulu.com/search?q=Elf', 'hulu://']);
    // On a Fire TV the app's own links come first, since its browser would take the web link.
    expect(watchUrls({ label: 'On Fubo', mine: false, serviceId: 'fubo', provider: 'fuboTV' }, 'Elf', undefined, 'android')).toEqual(['fubotv://', 'https://www.fubo.tv/']);
    expect(watchUrls({ label: 'Watch on Netflix', mine: true, serviceId: 'netflix' }, 'Elf', undefined, 'android')).toEqual(['nflx://www.netflix.com/search?q=Elf', 'nflx://', 'https://www.netflix.com/search?q=Elf']);
    // Even when YouTube is one of yours, another of yours comes first.
    expect(bestWatchOption([{ service: 'YouTube', offer: 'ads' }, { service: 'HBO Max', offer: 'subscription' }], ['youtube', 'max'])?.serviceId).toBe('max');
    expect(watchOptions([{ service: 'YouTube', offer: 'ads' }, { service: 'HBO Max', offer: 'subscription' }, { service: 'Max Amazon Channel', offer: 'subscription' }], []).map((o) => o.serviceId)).toEqual(['max', 'youtube']);
    // Free on YouTube comes after a real service, like Friends on Max.
    expect(bestWatchOption([{ service: 'YouTube', offer: 'ads' }, { service: 'HBO Max', offer: 'subscription' }], [])).toEqual({ label: 'On Max', mine: false, serviceId: 'max', provider: 'HBO Max' });
    expect(bestWatchOption([{ service: 'YouTube', offer: 'free' }], [])).toEqual({ label: 'Free on YouTube', mine: false, serviceId: 'youtube', provider: 'YouTube' });
    expect(bestWatchOption([], ['netflix'])).toBeUndefined();
  });

  it('falls back to where a Greek show streams in Greece, unless the person has that app', () => {
    const offers = [
      { service: 'Mega Play', offer: 'subscription' as const, country: 'GR' },
      { service: 'ERTFLIX', offer: 'free' as const, country: 'GR' },
    ];
    expect(bestWatchOption(offers, [], 'US')).toEqual({
      label: 'Free on ERTFLIX in Greece', mine: false, serviceId: 'ertflix', provider: 'ERTFLIX', abroad: 'Greece',
    });
    expect(bestWatchOption(offers, ['megaplay'], 'US')).toEqual({ label: 'Watch on Mega Play', mine: true, serviceId: 'megaplay', provider: 'Mega Play' });
    expect(bestWatchOption([{ service: 'Netflix', offer: 'subscription', country: 'US' }, ...offers], [], 'US')?.label).toBe('On Netflix');
    expect(bestWatchOption(offers, [], 'GR')?.label).toBe('Free on ERTFLIX');
    expect(serviceFor('ANT1+')?.id).toBe('ant1');
  });

  it('sends Watch to the streaming app, then its site, then a search for it on that service, never TMDB', () => {
    const tmdb = 'https://www.themoviedb.org/tv/1/watch';
    expect(watchUrls({ label: 'Watch on Netflix', mine: true, serviceId: 'netflix' }, 'Stranger Things', tmdb)).toEqual([
      'nflx://www.netflix.com/search?q=Stranger%20Things',
      'https://www.netflix.com/search?q=Stranger%20Things',
    ]);
    expect(watchUrls({ label: 'On Hulu', mine: false, serviceId: 'hulu' }, 'Shōgun & Co', tmdb)).toEqual(['https://www.hulu.com/search?q=Sh%C5%8Dgun%20%26%20Co']);
    expect(watchUrls({ label: 'On Kanopy', mine: false, provider: 'Kanopy' }, 'X', tmdb)).toEqual(['https://www.google.com/search?q=watch%20X%20on%20Kanopy']);
    expect(watchUrls({ label: 'On Starz', mine: false, serviceId: 'starz' }, 'X', tmdb)).toEqual(['starz://', 'https://www.starz.com/']);
    expect(watchUrls({ label: 'On Apple TV', mine: false, serviceId: 'apple' }, 'Severance', tmdb)).toEqual(['https://tv.apple.com/search?term=Severance']);
    expect(watchUrls({ label: 'Rent or buy', mine: false }, 'X', tmdb)).toEqual(['https://www.google.com/search?q=watch%20X']);
    expect(watchUrls(undefined, 'X')).toEqual([]);
  });

  it('lists streaming services once, leaving out rent and buy', () => {
    expect(
      serviceNames([
        { service: 'Max', offer: 'subscription' },
        { service: 'Max Amazon Channel', offer: 'subscription' },
        { service: 'Apple TV', offer: 'rent' },
        { service: 'Kanopy', offer: 'free' },
      ]),
    ).toEqual(['Max', 'Kanopy']);
  });
});
