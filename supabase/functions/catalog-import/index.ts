// Edge Function: save a search result into the shared catalog so it can be
// pinned to a shelf. The app sends only {kind, externalId}; the title's
// details are fetched from TMDB here, and written with the service role
// through upsert_provider_title. Returns {titleId}.
// Deploy: supabase functions deploy catalog-import
// Uses the TMDB_READ_TOKEN secret, plus SUPABASE_URL and the project's secret
// key, which Supabase provides to every function: SUPABASE_SECRET_KEYS on
// projects with the new API keys, SUPABASE_SERVICE_ROLE_KEY on older ones
// (legacy keys stop working at the end of 2026).
import { createClient } from 'npm:@supabase/supabase-js@2';

import { importTitle, parseImportRequest } from '../_shared/catalog.ts';
import { bearerToken, corsHeaders, json } from '../_shared/http.ts';
import { TmdbProvider } from '../_shared/providers/tmdb.ts';
import { ProviderError } from '../_shared/providers/types.ts';

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const key = (JSON.parse(keys) as Record<string, string>)['default'];
      if (key) return key;
    } catch {
      // Fall through to the legacy key.
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const token = bearerToken(req);
  const { data: auth } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!auth.user) return json({ error: 'Sign in first' }, 401);

  const request = parseImportRequest(await req.json().catch(() => null));
  if (!request) return json({ error: 'Send {kind: "movie" | "show", externalId}' }, 400);

  try {
    const tmdb = new TmdbProvider(Deno.env.get('TMDB_READ_TOKEN') ?? '');
    const titleId = await importTitle(tmdb, async (title) => {
      const { data, error } = await admin.rpc('upsert_provider_title', { t: title });
      if (error) throw new Error(error.message);
      return data as string;
    }, request);
    return json({ titleId });
  } catch (err) {
    const status = err instanceof ProviderError ? (err.status === 404 ? 404 : 502) : 500;
    console.error('catalog-import failed', err instanceof Error ? err.message : err);
    return json({ error: status === 404 ? 'That title was not found' : 'Could not save that title right now' }, status);
  }
});
