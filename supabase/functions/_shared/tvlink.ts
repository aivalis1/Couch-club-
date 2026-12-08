// Pure helpers for signing in on a TV with a phone.

// No 0/O or 1/I, so the code is easy to read off a TV across the room.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** An 8-character code like "K7Q4MDX2", from cryptographically random bytes. */
export function makeCode(bytes: Uint8Array): string {
  if (bytes.length < 8) throw new Error('need 8 random bytes');
  return Array.from(bytes.slice(0, 8), (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Accepts what a person types: spaces, dashes and lower case are fine. */
export function cleanCode(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{8}$/.test(code) ? code : undefined;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export type TvLinkRequest =
  | { action: 'start' }
  | { action: 'approve'; code: string }
  | { action: 'poll'; code: string; secret: string };

export function parseTvLinkRequest(body: unknown): TvLinkRequest | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  if (b.action === 'start') return { action: 'start' };
  const code = cleanCode(b.code);
  if (!code) return undefined;
  if (b.action === 'approve') return { action: 'approve', code };
  if (b.action === 'poll' && typeof b.secret === 'string' && /^[a-f0-9]{64}$/.test(b.secret)) return { action: 'poll', code, secret: b.secret };
  return undefined;
}
