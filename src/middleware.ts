import { defineMiddleware } from 'astro:middleware';
import { getSessionUser } from './lib/auth';
import { resolveClientIp } from './lib/clientIp';
import { startTermDraftScheduler } from './lib/termDraftSchedule';
import { withRequestDb } from './db';

// Node server only (no-op on Cloudflare): starts the daily AI term draft timer.
startTermDraftScheduler();

function isCrossSite(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()]
        .filter((h): h is string => !!h)
        .map((h) => h.toLowerCase());
      if (!hosts.includes(originHost)) return true;
    } catch {
      return true;
    }
  }
  return request.headers.get('sec-fetch-site') === 'cross-site';
}

const CANONICAL_HOST = 'www.mindthegapcasopis.cz';
const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`;

export const onRequest = defineMiddleware(async (context, next) => {
  // One canonical variant: https://www.mindthegapcasopis.cz. Other variants get a 301/308 redirect.
  // An https upgrade runs only when X-Forwarded-Proto explicitly says "http". Without that
  // header we cannot tell a direct http request from a TLS-terminating proxy that forwards
  // http, so upgrading www would loop forever. The host redirect always targets https.
  const host = (context.request.headers.get('host') ?? '').toLowerCase().split(':')[0];
  const proto = (context.request.headers.get('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase();
  if (host === 'mindthegapcasopis.cz' || host === CANONICAL_HOST) {
    if (host !== CANONICAL_HOST || proto === 'http') {
      const target = new URL(context.url.pathname + context.url.search, CANONICAL_ORIGIN);
      const status = context.request.method === 'GET' || context.request.method === 'HEAD' ? 301 : 308;
      return new Response(null, { status, headers: { Location: target.toString() } });
    }
  }
  if (
    context.request.method === 'POST' &&
    context.url.pathname.startsWith('/api/') &&
    isCrossSite(context.request)
  ) {
    return new Response('Forbidden', { status: 403 });
  }
  if (context.url.pathname.startsWith('/uploads/')) return next();
  context.locals.clientIp = resolveClientIp(context.request, context.clientAddress);
  return withRequestDb(async () => {
    try {
      context.locals.user = await getSessionUser(context.cookies);
    } catch {
      context.locals.user = null;
    }
    return next();
  });
});
