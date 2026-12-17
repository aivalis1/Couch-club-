// What a game reminder says, as a phone notification or an email. Kept apart from
// the function so it can be tested.

import { SITE } from './notify.ts';

/** The copy of the game a reminder keeps: whatever the game page needs to open. */
export interface ReminderGame {
  externalId?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  leagueName?: string;
  startsAt?: string;
  [key: string]: unknown;
}

export interface DueReminder {
  user_id: string;
  game: ReminderGame;
  starts_at: string;
  minutes_before: number;
  tokens: string[];
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function matchup(game: ReminderGame): string {
  const home = game.homeTeamName?.trim();
  const away = game.awayTeamName?.trim();
  return home && away ? `${home} v ${away}` : home || away || 'Your game';
}

/** "starts in 15 minutes", "starts in an hour", "is starting now", from how long is really left. */
export function startsIn(startsAt: string, now = Date.now()): string {
  const mins = Math.round((new Date(startsAt).getTime() - now) / 60000);
  if (mins <= 1) return 'is starting now';
  if (mins >= 55 && mins <= 65) return 'starts in an hour';
  if (mins > 65) return `starts in ${Math.round(mins / 60)} hours`;
  return `starts in ${mins} minutes`;
}

/** The app's own link to the game's page; the website uses the same path. */
export function gamePath(game: ReminderGame): string {
  return `/game?g=${encodeURIComponent(JSON.stringify(game))}`;
}

/** One Expo push message per phone. No badge: a reminder isn't an unread message. */
export function reminderPushes(due: DueReminder, now = Date.now()) {
  const title = `${matchup(due.game)} ${startsIn(due.starts_at, now)}`;
  const body = `${due.game.leagueName ? `${due.game.leagueName} · ` : ''}Tap for where to watch`;
  return due.tokens.map((to) => ({
    to,
    title,
    body,
    sound: 'default',
    threadId: 'game-reminders',
    data: { url: gamePath(due.game) },
  }));
}

export function reminderEmail(due: DueReminder, now = Date.now()) {
  const name = matchup(due.game);
  const when = startsIn(due.starts_at, now);
  const url = `${SITE}${gamePath(due.game)}`;
  const league = due.game.leagueName ? ` (${escape(due.game.leagueName)})` : '';
  return {
    subject: `${name} ${when}`,
    html: `<h2>${escape(name)} ${when}</h2>
<p>You asked Couch Club to remind you about this game${league}. Here's where to watch it.</p>
<p><a href="${url}" style="display:inline-block;background:#E0483E;color:#ffffff;padding:12px 24px;border-radius:24px;text-decoration:none;font-weight:700;">Where to watch</a></p>
<p style="color:#888888;font-size:12px;">You get this because you tapped Remind me on the game. Install Couch Club on your iPhone to get reminders as notifications instead.</p>`,
  };
}
