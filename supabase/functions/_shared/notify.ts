// What the notification emails say. Kept apart from the function so it can be tested.

export const SITE = 'https://couchclubtv.com';

export type NotifyRequest =
  | { kind: 'group'; groupId: string; userId: string }
  | { kind: 'friend'; userId: string }
  | { kind: 'message'; messageId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseNotifyRequest(body: unknown): NotifyRequest | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.kind === 'group' && typeof b.groupId === 'string' && UUID.test(b.groupId) && typeof b.userId === 'string' && UUID.test(b.userId)) {
    return { kind: 'group', groupId: b.groupId, userId: b.userId };
  }
  if (b.kind === 'friend' && typeof b.userId === 'string' && UUID.test(b.userId)) return { kind: 'friend', userId: b.userId };
  if (b.kind === 'message' && typeof b.messageId === 'string' && UUID.test(b.messageId)) return { kind: 'message', messageId: b.messageId };
  return null;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(heading: string, text: string, button: string, url: string): string {
  return `<h2>${heading}</h2>
<p>${text}</p>
<p><a href="${url}" style="display:inline-block;background:#E0483E;color:#ffffff;padding:12px 24px;border-radius:24px;text-decoration:none;font-weight:700;">${button}</a></p>
<p style="color:#888888;font-size:13px;">Or open ${url}</p>
<p style="color:#888888;font-size:12px;">Too many emails? <a href="${SITE}/notifications" style="color:#888888;">Choose which emails you get</a>.</p>`;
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

/**
 * A friend's message has sat unread for a while. Sent at most once per
 * conversation until it's opened, so `unread` can be more than one.
 */
export function messageEmail(fromName: string, fromId: string, showName: string | null, text: string | null, unread = 1) {
  const from = escape(fromName);
  const more = unread > 1 ? ` (${unread} new messages)` : '';
  const what = showName ? `${from} sent you <b>${escape(showName)}</b> on Couch Club${more}.` : `${from} sent you a message on Couch Club${more}.`;
  const quote = text ? `</p><p style="border-left:3px solid #E0483E;padding-left:12px;color:#444444;">${escape(text.slice(0, 280))}` : '';
  const subject = unread > 1 ? `${unread} new messages from ${fromName}` : showName ? `${fromName} sent you ${showName}` : `${fromName} sent you a message`;
  return {
    subject,
    html: layout(showName ? `${from} thinks you'd like ${escape(showName)}` : `New message from ${from}`, what + quote, 'Open the chat', `${SITE}/chat/${fromId}`),
  };
}

/**
 * A group chat has messages that sat unread for a while. Sent at most once per
 * group until it's opened, so `unread` can be more than one.
 */
export function groupMessageEmail(groupName: string, groupId: string, fromName: string, showName: string | null, text: string | null, unread = 1) {
  const group = escape(groupName);
  const from = escape(fromName);
  const more = unread > 1 ? ` (${unread} new messages)` : '';
  const what = showName ? `${from} shared <b>${escape(showName)}</b> in "${group}"${more}.` : `${from} wrote in "${group}"${more}.`;
  const quote = text ? `</p><p style="border-left:3px solid #E0483E;padding-left:12px;color:#444444;">${escape(text.slice(0, 280))}` : '';
  const subject = unread > 1 ? `${unread} new messages in "${groupName}"` : `${fromName} wrote in "${groupName}"`;
  return {
    subject,
    html: layout(`New in "${group}"`, what + quote, 'Open the group', `${SITE}/group/${groupId}`),
  };
}

/** Someone commented on your post. Comments that arrive together go in one email. */
export function commentEmail(fromName: string, postId: string, postLabel: string | null, text: string | null, comments = 1) {
  const from = escape(fromName);
  const about = postLabel ? ` about <b>${escape(postLabel)}</b>` : '';
  const what = comments > 1 ? `${comments} new comments on your post${about}, the latest from ${from}.` : `${from} commented on your post${about}.`;
  const quote = text ? `</p><p style="border-left:3px solid #E0483E;padding-left:12px;color:#444444;">${escape(text.slice(0, 280))}` : '';
  const on = postLabel ? ` on your ${postLabel} post` : ' on your post';
  const subject = comments > 1 ? `${comments} new comments${on}` : `${fromName} commented${on}`;
  return {
    subject,
    html: layout(comments > 1 ? 'New comments on your post' : `${from} commented on your post`, what + quote, 'See the comments', `${SITE}/post?id=${postId}`),
  };
}

export type EmailKind = 'messages' | 'friend_requests' | 'groups' | 'comments';

/** Whether someone's settings allow this email. No settings saved means every email is on. */
export function wantsEmail(settings: Partial<Record<`email_${EmailKind}`, boolean>> | null | undefined, kind: EmailKind): boolean {
  return settings?.[`email_${kind}`] !== false;
}

/** Only fresh actions send mail, so calling twice or late does nothing. */
export const isFresh = (iso: string | null | undefined, now = Date.now()) => !!iso && now - new Date(iso).getTime() < 5 * 60 * 1000;
