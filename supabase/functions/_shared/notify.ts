// What the notification emails say. Kept apart from the function so it can be tested.

export const SITE = 'https://couchclubtv.com';

export type NotifyRequest = { kind: 'group'; groupId: string; userId: string } | { kind: 'friend'; userId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseNotifyRequest(body: unknown): NotifyRequest | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.kind === 'group' && typeof b.groupId === 'string' && UUID.test(b.groupId) && typeof b.userId === 'string' && UUID.test(b.userId)) {
    return { kind: 'group', groupId: b.groupId, userId: b.userId };
  }
  if (b.kind === 'friend' && typeof b.userId === 'string' && UUID.test(b.userId)) return { kind: 'friend', userId: b.userId };
  return null;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(heading: string, text: string, button: string, url: string): string {
  return `<h2>${heading}</h2>
<p>${text}</p>
<p><a href="${url}" style="display:inline-block;background:#E0483E;color:#ffffff;padding:12px 24px;border-radius:24px;text-decoration:none;font-weight:700;">${button}</a></p>
<p style="color:#888888;font-size:13px;">Or open ${url}</p>`;
}

export function groupEmail(fromName: string, groupName: string, groupId: string) {
  const from = escape(fromName);
  const group = escape(groupName);
  return {
    subject: `${fromName} added you to "${groupName}" on Couch Club`,
    html: layout(`You're in "${group}"`, `${from} added you to the group "${group}" on Couch Club. Chat, and share what you're watching.`, 'Open the group', `${SITE}/group/${groupId}`),
  };
}

export function friendEmail(fromName: string) {
  const from = escape(fromName);
  return {
    subject: `${fromName} wants to be friends on Couch Club`,
    html: layout(`${from} wants to be friends`, `${from} sent you a friend request on Couch Club. Accept it to see what they're watching.`, 'See the request', `${SITE}/find`),
  };
}

/** Only fresh actions send mail, so calling twice or late does nothing. */
export const isFresh = (iso: string | null | undefined, now = Date.now()) => !!iso && now - new Date(iso).getTime() < 5 * 60 * 1000;
