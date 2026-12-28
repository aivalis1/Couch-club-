export type SocialId = 'instagram' | 'tiktok' | 'x' | 'facebook' | 'youtube' | 'threads' | 'snapchat';

/** Usernames by site. Only usernames are kept; the link is always built here. */
export type Socials = Partial<Record<SocialId, string>>;

export interface Network {
  id: SocialId;
  name: string;
  icon: 'logo-instagram' | 'logo-tiktok' | 'logo-x' | 'logo-facebook' | 'logo-youtube' | 'logo-threads' | 'logo-snapchat';
  /** The site's addresses, for reading a pasted link. */
  hosts: string[];
  username: RegExp;
  link: (username: string) => string;
}

/** The sites a profile can link to, in the order they show. */
export const NETWORKS: Network[] = [
  { id: 'instagram', name: 'Instagram', icon: 'logo-instagram', hosts: ['instagram.com'], username: /^[A-Za-z0-9._]{1,30}$/, link: (u) => `https://www.instagram.com/${u}/` },
  { id: 'tiktok', name: 'TikTok', icon: 'logo-tiktok', hosts: ['tiktok.com'], username: /^[A-Za-z0-9._]{2,24}$/, link: (u) => `https://www.tiktok.com/@${u}` },
  { id: 'x', name: 'X', icon: 'logo-x', hosts: ['x.com', 'twitter.com'], username: /^[A-Za-z0-9_]{1,15}$/, link: (u) => `https://x.com/${u}` },
  { id: 'facebook', name: 'Facebook', icon: 'logo-facebook', hosts: ['facebook.com', 'fb.com'], username: /^[A-Za-z0-9.]{3,50}$/, link: (u) => (/^\d+$/.test(u) ? `https://www.facebook.com/profile.php?id=${u}` : `https://www.facebook.com/${u}`) },
  { id: 'youtube', name: 'YouTube', icon: 'logo-youtube', hosts: ['youtube.com'], username: /^[A-Za-z0-9._-]{3,30}$/, link: (u) => `https://www.youtube.com/@${u}` },
  { id: 'threads', name: 'Threads', icon: 'logo-threads', hosts: ['threads.com', 'threads.net'], username: /^[A-Za-z0-9._]{1,30}$/, link: (u) => `https://www.threads.com/@${u}` },
  { id: 'snapchat', name: 'Snapchat', icon: 'logo-snapchat', hosts: ['snapchat.com'], username: /^[A-Za-z0-9._-]{3,15}$/, link: (u) => `https://www.snapchat.com/add/${u}` },
];

/**
 * The username in what someone typed: "steve", "@steve", or a link to their
 * profile. Undefined when it isn't one, such as a link to another site or to
 * a single post.
 */
export function readUsername(network: Network, typed: string): string | undefined {
  let text = typed.trim();
  // A slash or a leading site name means a link: a username has neither.
  const isLink = text.includes('/') || network.hosts.some((h) => text.toLowerCase().startsWith(h));
  if (isLink) {
    const m = text.match(/^(?:https?:\/\/)?(?:www\.|m\.|mobile\.)?([^/?#]+)\/?([^?#]*)(?:\?([^#]*))?/i);
    if (!m || !network.hosts.includes(m[1].toLowerCase())) return undefined;
    const parts = m[2].split('/').filter(Boolean);
    if (network.id === 'facebook' && parts[0] === 'profile.php') {
      text = m[3]?.match(/(?:^|&)id=(\d+)/)?.[1] ?? '';
    } else {
      if (network.id === 'snapchat' && (parts[0] === 'add' || parts[0] === '@')) parts.shift();
      // YouTube's older channel links have no username, and /p/… or /watch is not a profile.
      if (network.id === 'youtube' && !parts[0]?.startsWith('@')) return undefined;
      if (parts.length !== 1) return undefined;
      text = parts[0];
    }
  }
  text = text.replace(/^@/, '');
  return network.username.test(text) ? text : undefined;
}

/** Reads every box on Edit profile: the usernames, and the sites whose box can't be read. */
export function readSocials(typed: Partial<Record<SocialId, string>>): { socials: Socials; wrong: Network[] } {
  const socials: Socials = {};
  const wrong: Network[] = [];
  for (const n of NETWORKS) {
    const text = typed[n.id]?.trim();
    if (!text) continue;
    const username = readUsername(n, text);
    if (username) socials[n.id] = username;
    else wrong.push(n);
  }
  return { socials, wrong };
}

/** What to tell someone whose boxes couldn't be read. */
export function wrongSocials(wrong: Network[]): string {
  return `Check your ${wrong.map((n) => n.name).join(' and ')} username. Type just the username, or paste the link to your profile.`;
}

/** Usernames as saved on a profile; anything malformed is skipped. */
export function toSocials(raw: unknown): Socials {
  if (!raw || typeof raw !== 'object') return {};
  const saved = raw as Record<string, unknown>;
  const out: Socials = {};
  for (const n of NETWORKS) {
    const u = saved[n.id];
    if (typeof u === 'string' && n.username.test(u)) out[n.id] = u;
  }
  return out;
}
