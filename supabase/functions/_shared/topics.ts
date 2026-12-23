// What a row is about, beyond its genres. A genre like Documentary covers
// wolves and war rooms alike, so rows also go by their name ("Nature") and by
// the keywords their loved titles carry. Kept free of Deno and HTTP.
import type { ProviderTitle } from './providers/types.ts';

export interface Topic {
  id: string;
  /** What people type in a row's name. */
  named: RegExp;
  /** Matches a title's name or one of its keywords. */
  keyword: RegExp;
  /** Matches a title's description; stricter, as words there are looser ("human nature"). */
  text: RegExp;
  /** TMDB keywords to look titles up by. */
  search: string[];
  /** A title with one of these genres is on the topic by that alone. */
  genres?: number[];
  /** Titles must also have one of these genres. */
  within?: number[];
}

// Order matters: World War II comes before war, and covers it.
export const TOPICS: Topic[] = [
  {
    id: 'ww2',
    named: /\b(world war (2|ii|two)|ww ?(2|ii)|wwii|second world war)\b/i,
    keyword: /\b(world war ii|world war 2|world war two|second world war|wwii|ww2|nazis?|nazism|hitler|third reich|holocaust|d-day|pearl harbor|auschwitz|normandy|dunkirk|stalingrad|hiroshima)\b/i,
    text: /\b(world war ii|world war 2|world war two|second world war|wwii|ww2|nazis?|hitler|third reich|holocaust|d-day|pearl harbor|auschwitz)\b/i,
    search: ['world war ii', 'nazi', 'holocaust (shoah)'],
  },
  {
    id: 'war',
    named: /\b(war|wars|military)\b/i,
    keyword: /\b(war|wars|military|soldiers?|battle|battlefield|army)\b/i,
    text: /\b(war|wartime|soldiers?|battlefield|troops)\b/i,
    search: ['war', 'military', 'soldier'],
    genres: [10752, 10768],
  },
  {
    id: 'nature',
    named: /\b(nature|wildlife|animals?|wilderness|outdoors?|planet earth)\b/i,
    keyword: /\b(nature|natural world|natural history|wildlife|animals?|wilderness|oceans?|marine life|rainforest|jungle|ecology|ecosystem|national parks?|planet earth|arctic|antarctica|birds?|safari|taiga|siberia|savannah?|predators?|biodiversity)\b/i,
    text: /\b(wildlife|natural world|natural history|wilderness|animal kingdom|animals|ecosystems?|rainforests?|national parks?|habitats?|species|marine life|oceans|coral reefs?|savannah?|taiga)\b/i,
    search: ['nature', 'wildlife', 'nature documentary', 'animals', 'wilderness', 'ocean'],
  },
  {
    id: 'political',
    named: /\b(politics|political|government|conspirac(y|ies))\b/i,
    keyword: /\b(politics|political|politicians?|government|presidents?|presidential|elections?|conspirac(y|ies)|conspiracy theory|corruption|activis[mt]s?|propaganda|democracy|white house|cia|fbi|whistleblower|9\/11|september 11|surveillance|social issues?|lobbying)\b/i,
    text: /\b(politics|political|politicians?|governments?|president|presidential|elections?|conspirac(y|ies)|corruption|activists?|propaganda|democracy|white house|cia|whistleblowers?|9\/11|september 11)\b/i,
    search: ['politics', 'political documentary', 'conspiracy', 'corruption', 'government', 'activism'],
  },
  {
    id: 'travel',
    named: /\b(travel|travels|travell?ing|trips?|vacations?|road trips?)\b/i,
    keyword: /\b(travel|travels|travell?er|travell?ing|travelogue|travel show|tourism|tourist|road trip|backpacking|globetrotting|around the world|expedition)\b/i,
    text: /\b(travels|travell?er|travell?ing|travelogue|tourists?|road trip|around the world|across the globe|destinations?|globe-?trotting)\b/i,
    search: ['travel', 'travelogue', 'travel documentary', 'tourism', 'road trip'],
  },
  {
    id: 'christmas',
    named: /\b(christmas|xmas|holidays?|festive)\b/i,
    keyword: /\b(christmas|xmas|santa|santa claus|north pole|grinch|nutcracker|scrooge|holiday season)\b/i,
    text: /\b(christmas|xmas|santa|yuletide)\b/i,
    search: ['christmas', 'santa claus', 'christmas movie', 'holiday season'],
  },
  {
    id: 'halloween',
    named: /\bhalloween\b/i,
    keyword: /\b(halloween|trick or treat(ing)?|haunted house|witch(es)?)\b/i,
    text: /\bhalloween\b/i,
    search: ['halloween', 'trick or treating'],
  },
  {
    id: 'horror',
    named: /\b(horror|scary|spooky|creepy)\b/i,
    keyword: /\b(horror|slasher|ghosts?|haunting|haunted|haunted house|supernatural horror|demons?|demonic possession|possession|zombies?|vampires?|werewol(f|ves)|occult|gore|paranormal|evil doll|killer doll|witchcraft)\b/i,
    text: /\b(horror|horrors|terrifying|haunted|haunting|demonic|zombies?|vampires?|undead)\b/i,
    search: ['horror', 'horror anthology', 'slasher', 'haunting', 'ghost', 'zombie'],
    genres: [27],
  },
  {
    id: 'murder',
    named: /\b(murders?|whodunn?its?|true crime|killers?|serial killers?)\b/i,
    keyword: /\b(murders?|murderer|murder mystery|serial killers?|killers?|homicide|whodunn?it|true crime|murder investigation|cold case)\b/i,
    text: /\b(murders?|murdered|murderers?|serial killers?|killers?|killings?|homicides?|whodunn?it)\b/i,
    search: ['murder', 'murder mystery', 'murder investigation', 'serial killer', 'whodunit', 'true crime'],
    within: [80, 9648],
  },
  {
    id: 'food',
    named: /\b(food|cooking|baking|chefs?|foodie)\b/i,
    keyword: /\b(food|cooking|baking|chefs?|cuisine|restaurants?|gastronomy|culinary)\b/i,
    text: /\b(food|cooking|baking|bakers?|chefs?|cuisine|culinary)\b/i,
    search: ['food', 'cooking', 'chef', 'baking', 'restaurant'],
  },
  {
    id: 'space',
    named: /\b(space|astronomy|universe|cosmos|nasa)\b/i,
    keyword: /\b(space|outer space|astronomy|universe|cosmos|nasa|astronauts?|space travel|space exploration|planets?)\b/i,
    text: /\b(outer space|astronomy|universe|cosmos|nasa|astronauts?|spaceship|spacecraft)\b/i,
    search: ['space', 'astronomy', 'astronaut', 'nasa', 'space travel'],
  },
];

/** The topics a row's name asks for, or its chip's when the name asks for none. */
export function namedTopics(name = '', chip = ''): Topic[] {
  const find = (s: string) => {
    const hits = TOPICS.filter((t) => t.named.test(s));
    return hits.some((t) => t.id === 'ww2') ? hits.filter((t) => t.id !== 'war') : hits;
  };
  const own = find(name);
  return own.length ? own : find(chip);
}

type Described = Pick<ProviderTitle, 'name' | 'overview' | 'genreIds'>;

/** Whether what's known of a title, with or without its keywords, puts it on a topic. */
export function onTopic(t: Described, topic: Topic, keywords: string[] = []): boolean {
  if (topic.genres?.some((g) => t.genreIds?.includes(g))) return true;
  return topic.keyword.test(t.name) || topic.text.test(t.overview ?? '') || keywords.some((k) => topic.keyword.test(k));
}

/** A topic's own genre rule, e.g. a murder row only has crime and mystery. */
export function withinTopic(t: Pick<ProviderTitle, 'genreIds'>, topic: Topic): boolean {
  return !topic.within || !t.genreIds?.length || topic.within.some((g) => t.genreIds!.includes(g));
}

/**
 * The topic of a row whose name isn't known (app builds from before rows sent
 * it): one that at least two, and most, of its loved titles are on.
 */
export function inferTopic(seeds: { title: Described; keywords: string[] }[]): Topic[] {
  const scored = TOPICS.map((topic) => ({ topic, n: seeds.filter((s) => onTopic(s.title, topic, s.keywords)).length }))
    .filter(({ n }) => n >= 2 && n >= seeds.length * 0.6)
    .sort((a, b) => b.n - a.n);
  return scored.slice(0, 1).map((s) => s.topic);
}
