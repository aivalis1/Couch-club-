// The streaming services people tick under Profile > My services, by the same
// ids the app uses (apps/mobile/src/lib/watch.ts SERVICES), and the provider
// name starts that count as each one. TMDB (through JustWatch) names a service
// in several ways, so "Netflix Standard with Ads" counts as Netflix.
// Keep in step with the app's list.
export const SERVICE_MATCHES: Record<string, string[]> = {
  netflix: ['netflix'],
  prime: ['amazonprimevideo', 'primevideo', 'amazonvideo'],
  disney: ['disneyplus', 'disney+'],
  max: ['max', 'hbomax'],
  hulu: ['hulu'],
  apple: ['appletvplus', 'appletv+', 'appletv'],
  peacock: ['peacock'],
  paramount: ['paramountplus', 'paramount+'],
  youtube: ['youtube'],
  espn: ['espnplus', 'espn+', 'espn'],
  starz: ['starz'],
  mgm: ['mgmplus', 'mgm+'],
  amc: ['amcplus', 'amc+'],
  britbox: ['britbox'],
  crunchyroll: ['crunchyroll'],
  tubi: ['tubi'],
  pluto: ['plutotv'],
  fubo: ['fubotv', 'fubo'],
  sling: ['slingtv'],
  dazn: ['dazn'],
  foxone: ['foxone'],
  youtubetv: ['youtubetv'],
  nflplus: ['nfl+', 'nflplus'],
  nbaleaguepass: ['nbaleaguepass'],
  mlbtv: ['mlbtv', 'mlb.tv'],
  bein: ['beinsports', 'bein'],
  usa: ['usanetwork'],
  ertflix: ['ertflix'],
  ant1: ['ant1'],
  megaplay: ['megaplay', 'megatv', 'megachannel'],
  alpha: ['alphatv', 'alpha'],
  skai: ['skai'],
  opentv: ['opentv', 'openbeyond', 'open'],
  startv: ['starchannel', 'startv'],
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]/g, '');

/** Which service id a provider name is, if any. */
export function serviceIdFor(providerName: string): string | undefined {
  const name = squash(providerName);
  // YouTube TV before YouTube, so the longer match wins.
  const ids = Object.keys(SERVICE_MATCHES).sort((a, b) => longest(b) - longest(a));
  return ids.find((id) => SERVICE_MATCHES[id].some((m) => name === m || name.startsWith(m)));
}

const longest = (id: string) => Math.max(...SERVICE_MATCHES[id].map((m) => m.length));

/** The provider ids (from TMDB's provider list) that belong to any of these services. */
export function providerIdsFor(providers: { provider_id: number; provider_name: string }[], serviceIds: string[]): number[] {
  const want = new Set(serviceIds);
  const ids = providers.filter((p) => {
    // "Apple TV Channels", "Crunchyroll Amazon Channel": add-ons sold through
    // another app, with catalogs of services the person may not have. The
    // service's own entry covers it when they do.
    if (/channel/i.test(p.provider_name)) return false;
    const id = serviceIdFor(p.provider_name);
    return !!id && want.has(id);
  }).map((p) => p.provider_id);
  return [...new Set(ids)];
}
