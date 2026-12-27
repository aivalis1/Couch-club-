// Which languages someone's picks come in. TMDB's popularity is worldwide, so
// a list sorted by it can be nearly all Korean dramas or Japanese animation.
// Kept free of Deno and HTTP.
import type { ProviderTitle } from './providers/types.ts';

const COUNTRY_LANGUAGE: Record<string, string> = {
  AR: 'es', AT: 'de', BR: 'pt', CL: 'es', CO: 'es', CY: 'el', DE: 'de', DK: 'da', ES: 'es', FI: 'fi', FR: 'fr', GR: 'el',
  IN: 'hi', IT: 'it', JP: 'ja', KR: 'ko', MX: 'es', NL: 'nl', NO: 'no', PL: 'pl', PT: 'pt', SE: 'sv', TR: 'tr',
};

/** English, and the country's own language. */
export const languagesFor = (region: string): string[] => ['en', ...(COUNTRY_LANGUAGE[region.toUpperCase()] ? [COUNTRY_LANGUAGE[region.toUpperCase()]] : [])];

/** The country in a request, as two capital letters; US when there's none. */
export const parseCountry = (v: unknown): string => (typeof v === 'string' && /^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : 'US');

// What people call a row they want in another language.
const NAMED: [RegExp, string[]][] = [
  [/\b(k-?dramas?|k-?movies?|korean?)\b/i, ['ko']],
  [/\b(anime|manga|j-?dramas?|japan(ese)?)\b/i, ['ja']],
  [/\b(c-?dramas?|chinese|china|mandarin|cantonese|hong kong|kung fu|taiwan(ese)?)\b/i, ['zh', 'cn']],
  [/\b(bollywood|indian?|hindi|tollywood)\b/i, ['hi', 'ta', 'te', 'ml', 'kn']],
  [/\b(thai|thailand|lakorn)\b/i, ['th']],
  [/\b(asian?)\b/i, ['ko', 'ja', 'zh', 'cn', 'th', 'hi', 'ta', 'te', 'vi', 'id', 'tl']],
  [/\b(spanish|spain|mexican|mexico|latino|latin american?|telenovelas?|novelas?)\b/i, ['es']],
  [/\b(french|france)\b/i, ['fr']],
  [/\b(greek|greece)\b|ελλην|ελλάδ/i, ['el']],
  [/\b(turkish|turkey|dizi)\b/i, ['tr']],
  [/\b(german|germany)\b/i, ['de']],
  [/\b(italian|italy)\b/i, ['it']],
  [/\b(portuguese|brazil(ian)?|portugal)\b/i, ['pt']],
  [/\b(scandinavian?|scandi|nordic|swedish|danish|norwegian)\b/i, ['sv', 'da', 'no', 'fi', 'is']],
  [/\b(polish|poland)\b/i, ['pl']],
];
const ANY = /\b(foreign|international|world cinema|subtitled|subtitles)\b/i;

/** The languages a row's name asks for ("K-dramas"), 'any' for "Foreign films", or none. */
export function namedLanguages(name = ''): string[] | 'any' | undefined {
  if (ANY.test(name)) return 'any';
  const found = [...new Set(NAMED.flatMap(([word, langs]) => (word.test(name) ? langs : [])))];
  return found.length ? found : undefined;
}

/**
 * The languages a row's picks come in: the ones its name asks for, otherwise
 * the person's own. A language most of the row's loved titles are in counts
 * too; one or two aren't enough to fill the row with it. Undefined means every language.
 */
export function rowLanguages(name: string | undefined, country: string, seeds: Pick<ProviderTitle, 'language'>[] = []): string[] | undefined {
  const named = namedLanguages(name);
  if (named === 'any') return undefined;
  const counts = new Map<string, number>();
  for (const { language } of seeds) if (language) counts.set(language, (counts.get(language) ?? 0) + 1);
  const loved = [...counts].filter(([, n]) => n * 2 > seeds.length).map(([l]) => l);
  return [...new Set([...(named ?? languagesFor(country)), ...loved])];
}

/** Whether a title is in one of the languages. One whose language isn't known is. */
export const inLanguages = (t: Pick<ProviderTitle, 'language'>, languages?: string[]): boolean =>
  !languages || !t.language || languages.includes(t.language);
