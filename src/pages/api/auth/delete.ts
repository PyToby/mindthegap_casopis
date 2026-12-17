import type { APIRoute } from 'astro';
import { eq, or } from 'drizzle-orm';
import { db } from '../../../db';
import { newsletterSubscribers, users } from '../../../db/schema';
import { destroySession } from '../../../lib/auth';

export const POST: APIRoute = async ({ locals, cookies, redirect }) => {
  const user = locals.user;
  if (!user) return redirect('/prihlasit');
  await db
    .delete(newsletterSubscribers)
    .where(
      or(eq(newsletterSubscribers.userId, user.id), eq(newsletterSubscribers.email, user.email)),
    );
  await db.delete(users).where(eq(users.id, user.id));
  await destroySession(cookies);
  cookies.delete('mtg_nl', { path: '/' });
  return redirect('/');
};
