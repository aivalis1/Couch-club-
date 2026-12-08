import type { Category } from '@/lib/board';

/**
 * Placeholder board shown until sign-in and the catalog are wired up.
 * Titles carry no artwork on purpose: images arrive through the TMDB
 * adapter on the server, under its license terms.
 */
export const sampleBoard: Category[] = [
  {
    id: 'nerdy-docs',
    name: 'Nerdy docs',
    position: 0,
    shelves: [
      {
        id: 'ww2',
        name: 'WW2 docs',
        position: 0,
        items: [
          { id: 't1', name: 'The World at War', kind: 'show', year: 1973 },
          { id: 't2', name: 'Apocalypse: The Second World War', kind: 'show', year: 2009 },
          { id: 't3', name: 'They Shall Not Grow Old', kind: 'movie', year: 2018 },
        ],
      },
      {
        id: 'architecture',
        name: 'Architecture docs',
        position: 1,
        items: [
          { id: 't4', name: 'Abstract: The Art of Design', kind: 'show', year: 2017 },
          { id: 't5', name: 'My Architect', kind: 'movie', year: 2003 },
        ],
      },
      {
        id: 'blue-zones',
        name: 'Blue Zones & living longer',
        position: 2,
        items: [
          { id: 't6', name: 'Live to 100: Secrets of the Blue Zones', kind: 'show', year: 2023 },
        ],
      },
    ],
  },
  {
    id: 'comfort',
    name: 'Comfort rewatches',
    position: 1,
    shelves: [
      {
        id: 'sitcoms',
        name: 'Sitcoms',
        position: 0,
        items: [
          { id: 't7', name: 'Parks and Recreation', kind: 'show', year: 2009 },
          { id: 't8', name: 'Abbott Elementary', kind: 'show', year: 2021, newEpisodeAt: '2026-11-19' },
        ],
      },
    ],
  },
];
