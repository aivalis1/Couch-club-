// Small helpers shared by the Edge Functions.

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

/** Reads a string field from the query string (GET) or a JSON body (POST). */
export async function readParam(req: Request, name: string): Promise<string | undefined> {
  if (req.method === 'GET') return new URL(req.url).searchParams.get(name) ?? undefined;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const v = body?.[name];
    return typeof v === 'string' ? v : undefined;
  } catch {
    return undefined;
  }
}

/** The caller's access token from the Authorization header, if any. */
export function bearerToken(req: Request): string | undefined {
  const header = req.headers.get('Authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1];
}
