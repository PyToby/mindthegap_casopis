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

export const onRequest = defineMiddleware(async (context, next) => {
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
