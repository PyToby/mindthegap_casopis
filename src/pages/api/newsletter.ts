import type { APIRoute } from 'astro';
import { db } from '../../db';
import { newsletterSubscribers } from '../../db/schema';
import { cookieSecure } from '../../lib/auth';
import { field, isEmail, readFormData, safeNext, withQuery } from '../../lib/forms';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const json = request.headers.get('x-requested-with') === 'fetch';
  let fd: FormData;
  try {
    fd = await readFormData(request, 8 * 1024);
  } catch {
    const message = 'Požadavek je příliš velký.';
    if (json) return new Response(JSON.stringify({ error: message }), { status: 400, headers: { 'content-type': 'application/json' } });
    return redirect(withQuery('/', 'error', message));
  }
  const next = safeNext(field(fd, 'next'), '/');
  const email = field(fd, 'email').toLowerCase();
  if (!isEmail(email)) {
    if (json) return new Response(JSON.stringify({ error: 'Zadej platný e-mail.' }), { status: 400, headers: { 'content-type': 'application/json' } });
    return redirect(withQuery(next, 'error', 'Zadej platný e-mail.', '#odber'));
  }
  await db
    .insert(newsletterSubscribers)
    .values({ email, isActive: true })
    .onConflictDoUpdate({
      target: newsletterSubscribers.email,
      set: { isActive: true, updatedAt: new Date() },
    });
  cookies.set('mtg_nl', '1', { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365, secure: cookieSecure() });
  if (json) return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  return redirect(withQuery(next, 'newsletter', 'ok', '#odber'));
};
