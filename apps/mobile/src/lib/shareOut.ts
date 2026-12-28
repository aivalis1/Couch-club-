import { Platform, Share } from 'react-native';

import type { Picture } from './sharePicture';
import type { Fixture } from './sportsApi';
import { pickPoster } from './watch';

/**
 * Shares text outside the app. Phones use the share sheet; browsers use theirs
 * when they have one, and otherwise copy the text so it can be pasted.
 * Returns 'copied' when the text went to the clipboard.
 */
export async function shareOut(message: string): Promise<'shared' | 'copied' | 'failed'> {
  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return 'shared';
  }
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav?.share) {
    try {
      await nav.share({ text: message });
      return 'shared';
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'shared';
    }
  }
  try {
    await nav?.clipboard.writeText(message);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** The Couch Club website, which opens on any phone or computer. */
export const SITE_URL = 'https://couchclubtv.com';

/** The iPhone app on the App Store. */
export const APP_STORE_URL = 'https://apps.apple.com/app/couch-club-tv-friends/id6845072300';

/** The website link: this site when running on the web, the Couch Club website otherwise. */
export function appLink(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const base = process.env.EXPO_BASE_URL ?? '';
    return `${window.location.origin}${base.replace(/\/$/, '')}/`;
  }
  return `${SITE_URL}/`;
}

/** The invite friends get: the App Store first, and the website for anyone not on an iPhone. */
export function inviteText(): string {
  return `Join me on Couch Club so we can share what we are watching. Get the iPhone app: ${APP_STORE_URL} or use it on the web: ${appLink()}`;
}

/**
 * Shared links live here: a page per show, game or team, so the post shows its own
 * picture with Couch Club's name, and tapping it opens Couch Club. The other half,
 * which reads these links, is supabase/functions/_shared/shareLinks.ts.
 */
export const SHARE_URL = 'https://share.couchclubtv.com';

/** The link to a title. It opens the title after sign-in, and iPhones see the App Store banner. */
export function titleLink(title: { kind: string; externalId: string; name?: string }): string {
  // Only the number matters; the words let people see what they're about to open.
  const words = (title.name ?? '').normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
  return `${SHARE_URL}/${title.kind === 'movie' ? 'movie' : 'show'}/${encodeURIComponent(title.externalId)}${words ? `/${words}` : ''}`;
}

/** A badge's address, shortened for a link: the two sites badges come from, or left out. */
function badgeToken(url?: string): string | undefined {
  const espn = /^https:\/\/a\.espncdn\.com\/i\/teamlogos\/((?:[a-z0-9-]+\/)+[a-z0-9-]+)\.png$/i.exec(url ?? '');
  if (espn) return `e/${espn[1]}`;
  const sdb = /^https:\/\/(?:r2|www)\.thesportsdb\.com\/images\/media\/team\/badge\/([a-z0-9]+)\.png/i.exec(url ?? '');
  return sdb ? `s/${sdb[1]}` : undefined;
}

function linkWith(path: string, params: Record<string, string | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  return `${SHARE_URL}/${path}?${q.toString()}`;
}

/** Something to share outside Couch Club: what it says, and the page it links to. */
export interface Outside {
  name: string;
  /** One sentence about it, without the link. */
  text: string;
  /** What comes just before the link. */
  lead: string;
  url: string;
  /** An email's subject. */
  subject: string;
  /** What to draw for Instagram and TikTok. */
  picture: Picture;
}

type Shareable = { kind: string; externalId: string; name: string; year?: number; posterPath?: string };

/** A show or film. The link opens its page on the website. */
export function outsideTitle(title: Shareable): Outside {
  const named = `${title.name}${title.year ? ` (${title.year})` : ''}`;
  return {
    name: title.name,
    text: `${named} is worth a watch.`,
    lead: 'See it on Couch Club:',
    url: titleLink(title),
    subject: `Watch ${named}`,
    picture: { kind: 'title', name: title.name, meta: [title.year, title.kind === 'movie' ? 'Film' : 'Series'].filter(Boolean).join(' · '), poster: pickPoster(title, 'w500') },
  };
}

/** A game counts as on now for this long after it starts; a saved post can be older. */
const LIVE_MS = 5 * 60 * 60 * 1000;

/** A game: the final score, that it's on now, or just who plays. Games have no public page, so the link opens Couch Club. */
export function outsideGame(game: Pick<Fixture, 'homeTeamName' | 'awayTeamName' | 'homeScore' | 'awayScore' | 'status' | 'startsAt' | 'leagueName' | 'homeBadge' | 'awayBadge'>, now = Date.now()): Outside {
  const versus = `${game.homeTeamName} v ${game.awayTeamName}`;
  const league = game.leagueName ? ` (${game.leagueName})` : '';
  const scored = game.homeScore != null && game.awayScore != null;
  const over = game.status === 'final' && scored;
  const live = game.status === 'live' && now - Date.parse(game.startsAt) < LIVE_MS;
  const text =
    over
      ? `Full time: ${game.homeTeamName} ${game.homeScore} - ${game.awayScore} ${game.awayTeamName}${league}.`
      : live
        ? `${versus}${league} is on now.`
        : `${versus}${league}.`;
  return {
    name: versus,
    text,
    lead: 'Follow your teams on Couch Club:',
    url: linkWith('game', {
      home: game.homeTeamName,
      away: game.awayTeamName,
      score: over ? `${game.homeScore}-${game.awayScore}` : undefined,
      league: game.leagueName,
      hb: badgeToken(game.homeBadge),
      ab: badgeToken(game.awayBadge),
    }),
    subject: versus,
    // No score while it's on: a picture stays up long after the score moves.
    picture: {
      kind: 'game',
      home: { name: game.homeTeamName, badge: game.homeBadge },
      away: { name: game.awayTeamName, badge: game.awayBadge },
      middle: over ? `${game.homeScore} - ${game.awayScore}` : 'v',
      when: over ? 'Full time' : live ? 'On now' : undefined,
      league: game.leagueName,
    },
  };
}

/** A team, linked like a game. */
export function outsideTeam(team: { name: string; leagueName?: string; badgeUrl?: string }): Outside {
  return { name: team.name, text: `I follow ${team.name}${team.leagueName ? ` (${team.leagueName})` : ''}.`, lead: 'Follow your teams on Couch Club:', url: linkWith('team', { name: team.name, league: team.leagueName, b: badgeToken(team.badgeUrl) }), subject: team.name, picture: { kind: 'team', name: team.name, badge: team.badgeUrl, league: team.leagueName } };
}

/** Your note, if any, then the sentence about it. */
function said(item: Outside, note?: string): string {
  const own = note?.trim();
  return own ? `${own}\n\n${item.text}` : item.text;
}

/** The whole message for a text, an email or WhatsApp: your note, what it is, and the link. */
export function outsideText(item: Outside, note?: string): string {
  return `${said(item, note)} ${item.lead} ${item.url}`;
}

/** Cuts a long note so the post still fits, keeping the sentence after it whole. */
function fitted(item: Outside, note: string | undefined, max: number): string {
  const own = Array.from(note?.trim() ?? '');
  const room = max - Array.from(item.text).length - 2;
  if (own.length <= room) return said(item, note);
  return room > 20 ? said(item, `${own.slice(0, room - 1).join('').trimEnd()}…`) : item.text;
}

/** The social apps with a page that opens a post with the words and link already in it. */
export type SocialShare = 'x' | 'facebook' | 'whatsapp' | 'threads';

/**
 * Opens a new post on X, Facebook, WhatsApp or Threads. Nothing is posted until
 * the person presses Post there. Facebook only takes the link, not the words.
 */
export function socialShareLink(to: SocialShare, item: Outside, note?: string): string {
  const link = encodeURIComponent(item.url);
  switch (to) {
    case 'x':
      // 280 in all, of which X counts any link as 23.
      return `https://x.com/intent/tweet?text=${encodeURIComponent(fitted(item, note, 250))}&url=${link}`;
    case 'threads':
      return `https://www.threads.com/intent/post?text=${encodeURIComponent(fitted(item, note, 480))}&url=${link}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${link}`;
    case 'whatsapp':
      return `https://wa.me/?text=${encodeURIComponent(outsideText(item, note))}`;
  }
}

/**
 * The share sheet, for Messenger and everything else on the phone.
 * The link goes separately on an iPhone, since some apps are only offered for links.
 */
export async function shareItem(item: Outside, note?: string): Promise<'shared' | 'copied' | 'failed'> {
  if (Platform.OS === 'ios') {
    await Share.share({ message: said(item, note), url: item.url });
    return 'shared';
  }
  return shareOut(outsideText(item, note));
}

/** Opens Messages with the recommendation filled in (works on iPhone, Android and Macs). */
export function smsLink(item: Outside, note?: string): string {
  return `sms:?&body=${encodeURIComponent(outsideText(item, note))}`;
}

/** Opens a new email with a subject and the recommendation, plus where to get the app. */
export function emailLink(item: Outside, note?: string): string {
  const body = `${outsideText(item, note)}\n\nNew to Couch Club? It's free. Get the iPhone app: ${APP_STORE_URL}`;
  return `mailto:?subject=${encodeURIComponent(item.subject)}&body=${encodeURIComponent(body)}`;
}

/** The app's own link to a title, which opens it in Couch Club on a phone that has the app. */
export function appTitleLink(path: string): string {
  return `couchclub://${path.replace(/^\//, '')}`;
}
