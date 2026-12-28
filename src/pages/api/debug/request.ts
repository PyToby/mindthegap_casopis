import type { APIRoute } from 'astro';
import { createHash, timingSafeEqual } from 'node:crypto';
import { resolveClientIp, proxyConfig } from '../../../lib/clientIp';
import { env } from '../../../lib/env';

/**
 * TEMPORARY diagnostic endpoint used to verify the reverse-proxy setup.
 * Protected by the DEBUG_PROBE_KEY secret. Remove after verification.
 */
export const GET: APIRoute = async ({ request, clientAddress }) => {
  const expected = env('DEBUG_PROBE_KEY')?.trim();
  if (!expected) return new Response('Not found', { status: 404 });
  const provided = (request.headers.get('x-debug-key') ?? '').trim();
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  if (!timingSafeEqual(a, b)) return new Response('Not found', { status: 404 });

  const config = proxyConfig();
  const headers: Record<string, string | null> = {};
  for (const name of ['x-forwarded-for', 'x-real-ip', 'cf-connecting-ip', 'host']) {
    headers[name] = request.headers.get(name);
  }
  return new Response(
    JSON.stringify(
      {
        astroClientAddress: clientAddress ?? null,
        headers,
        proxyConfig: config,
        resolvedClientIp: resolveClientIp(request, clientAddress, config),
      },
      null,
      2,
    ),
    { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } },
  );
};
