// Provider-neutral shapes. Each data source gets an adapter that returns
// these, so swapping TMDB for TheTVDB, or TheSportsDB for Sportmonks, is a
// new adapter and never a change to the app or the database.

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export type TitleKind = 'movie' | 'show';

export interface ProviderTitle {
  provider: string;
  externalId: string;
  kind: TitleKind;
  name: string;
  year?: number;
  overview?: string;
  posterPath?: string;
  genres: string[];
  runtimeMinutes?: number;
  popularity: number;
}

export type OfferType = 'subscription' | 'free' | 'ads' | 'rent' | 'buy';

export interface ProviderOffer {
  service: string;
  offer: OfferType;
  country: string;
}

export interface MetadataProvider {
  readonly name: string;
  searchTitles(query: string): Promise<ProviderTitle[]>;
  getTitle(kind: TitleKind, externalId: string): Promise<ProviderTitle>;
}

export interface AvailabilityProvider {
  readonly name: string;
  getOffers(kind: TitleKind, externalId: string, country: string): Promise<ProviderOffer[]>;
}

export interface ProviderTeam {
  provider: string;
  externalId: string;
  leagueId: string;
  name: string;
  shortName?: string;
  badgeUrl?: string;
}

export type FixtureStatus = 'scheduled' | 'live' | 'final' | 'postponed';

export interface ProviderFixture {
  provider: string;
  externalId: string;
  leagueId: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeTeamName: string;
  awayTeamName: string;
  startsAt: string; // ISO 8601, UTC
  status: FixtureStatus;
  homeScore?: number;
  awayScore?: number;
}

export interface SportsProvider {
  readonly name: string;
  listTeams(leagueId: string): Promise<ProviderTeam[]>;
  nextFixtures(teamExternalId: string): Promise<ProviderFixture[]>;
}

export class ProviderError extends Error {
  readonly provider: string;
  readonly status: number;
  constructor(provider: string, status: number, message: string) {
    super(`${provider}: ${message}`);
    this.provider = provider;
    this.status = status;
  }
}

export async function getJson(fetchFn: FetchFn, provider: string, url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetchFn(url, init);
  if (!res.ok) {
    throw new ProviderError(provider, res.status, `HTTP ${res.status} for ${new URL(url).pathname}`);
  }
  return res.json();
}
