import { defineMiddleware } from 'astro:middleware';
import { getSessionUser } from './lib/auth';
import { withRequestDb } from './db';

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.url.pathname.startsWith('/uploads/')) return next();
  return withRequestDb(async () => {
    try {
      context.locals.user = await getSessionUser(context.cookies);
    } catch {
      context.locals.user = null;
    }
    return next();
  });
});
