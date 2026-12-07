import type { MetadataProvider, ProviderTitle, TitleKind } from './providers/types.ts';

export interface ImportRequest {
  kind: TitleKind;
  externalId: string;
}

/** Validates the body the app sends to catalog-import. */
export function parseImportRequest(body: unknown): ImportRequest | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const { kind, externalId } = body as Record<string, unknown>;
  if (kind !== 'movie' && kind !== 'show') return undefined;
  if (typeof externalId !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(externalId)) return undefined;
  return { kind, externalId };
}

/** Saves a provider title in our catalog and returns our title ID. */
export type SaveTitle = (title: ProviderTitle) => Promise<string>;

/**
 * Fetches the title from the provider (never trusting the app's copy of the
 * name, poster or year) and saves it to the catalog.
 */
export async function importTitle(provider: MetadataProvider, save: SaveTitle, req: ImportRequest): Promise<string> {
  const title = await provider.getTitle(req.kind, req.externalId);
  if (!title.name) throw new Error(`${provider.name} returned a title without a name`);
  return save(title);
}
