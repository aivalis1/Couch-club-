import { router } from 'expo-router';

import type { PickTitle } from './watch';

/** Opens a title's page. The name and poster go along so the page draws at once. */
export function openTitle(title: PickTitle, rowId?: string) {
  router.push({
    pathname: '/title',
    params: {
      kind: title.kind,
      id: title.externalId,
      name: title.name,
      year: title.year ? String(title.year) : '',
      poster: title.posterPath ?? '',
      backdrop: title.backdropPath ?? '',
      row: rowId ?? '',
    },
  });
}
