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
  /** A film's release date or a show's first episode, as YYYY-MM-DD. */
  releaseDate?: string;
  overview?: string;
  posterPath?: string;
  backdropPath?: string;
  genres: string[];
  /** TMDB genre ids, for keeping a row's picks on its theme. */
  genreIds?: number[];
  /** The language it was first made in, like "en" or "ko". */
  language?: string;
  runtimeMinutes?: number;
  popularity: number;
}

/** A title's detail page: the title, where to watch it, and a trailer. */
export interface TitleDetails extends ProviderTitle {
  /** YouTube video key of the best official trailer, if there is one. */
  trailerKey?: string;
  /** Pictures from it with no writing on them, best first, when asked for. */
  stills?: string[];
  /** The provider's where-to-watch page for the person's country. */
  watchLink?: string;
  offers: ProviderOffer[];
  /** What it's about, as the provider tags it: "wildlife", "christmas". */
  keywords?: string[];
}

export interface Keyword {
  id: number;
  name: string;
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

/** What the Watch tab needs: picks based on a title, and titles that fit a theme. */
export interface DiscoveryProvider {
  readonly name: string;
  recommendations(kind: TitleKind, externalId: string, page?: number): Promise<ProviderTitle[]>;
  searchKeywords(query: string): Promise<Keyword[]>;
  discoverByKeywords(kind: TitleKind, keywordIds: number[], page?: number): Promise<ProviderTitle[]>;
  getDetails(kind: TitleKind, externalId: string, country: string): Promise<TitleDetails>;
  /** One title's keywords. */
  titleKeywords?(kind: TitleKind, externalId: string): Promise<string[]>;
  /** Popular titles with any of the keywords and all of the genres, first made in the language if there is one. */
  discoverTopic?(kind: TitleKind, keywordIds: number[], genreIds: number[], page?: number, language?: string): Promise<ProviderTitle[]>;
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
  leagueName?: string;
  sport?: string;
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
  leagueName?: string;
  homeBadge?: string;
  awayBadge?: string;
  venue?: string;
}

export interface SportsProvider {
  readonly name: string;
  listTeams(leagueId: string): Promise<ProviderTeam[]>;
  nextFixtures(teamExternalId: string): Promise<ProviderFixture[]>;
}

/** Any team in any league, for the team picker and team pages. */
export interface TeamDirectory {
  searchTeams(query: string): Promise<ProviderTeam[]>;
  teamsInLeague(providerLeagueId: string): Promise<ProviderTeam[]>;
  lastFixtures(teamExternalId: string): Promise<ProviderFixture[]>;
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
