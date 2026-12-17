import type { APIRoute } from 'astro';
import { db } from '../../db';
import { newsletterSubscribers } from '../../db/schema';
import { COOKIE_SECURE } from '../../lib/auth';
import { field, isEmail, safeNext, withQuery } from '../../lib/forms';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const fd = await request.formData();
  const next = safeNext(field(fd, 'next'), '/');
  const email = field(fd, 'email').toLowerCase();
  if (!isEmail(email)) return redirect(withQuery(next, 'error', 'Zadej platný e-mail.', '#odber'));
  await db
    .insert(newsletterSubscribers)
    .values({ email, isActive: true })
    .onConflictDoUpdate({
      target: newsletterSubscribers.email,
      set: { isActive: true, updatedAt: new Date() },
    });
  cookies.set('mtg_nl', '1', { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365, secure: COOKIE_SECURE });
  return redirect(withQuery(next, 'newsletter', 'ok', '#odber'));
};
