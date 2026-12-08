import { router } from 'expo-router';

import type { Team } from './sportsApi';

/** Opens a team's page, carrying its name and badge so it draws at once. */
export function openTeam(t: Team) {
  router.push({
    pathname: '/team/[id]',
    params: { id: t.externalId, name: t.name, badge: t.badgeUrl ?? '', league: t.leagueName ?? '', sport: t.sport ?? '', short: t.shortName ?? '' },
  });
}
