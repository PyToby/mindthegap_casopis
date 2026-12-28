import type { APIRoute } from 'astro';
import { eq, or } from 'drizzle-orm';
import { db } from '../../../db';
import { newsletterSubscribers, users } from '../../../db/schema';
import { cookieSecure } from '../../../lib/auth';
import { checked, field, readFormData, withQuery } from '../../../lib/forms';

export const POST: APIRoute = async ({ request, locals, cookies, redirect }) => {
  const user = locals.user;
  if (!user) return redirect('/prihlasit');
  try {
    const fd = await readFormData(request, 8 * 1024);
    const username = field(fd, 'username');
    if (username.length < 2 || username.length > 45) throw new Error('Jméno je příliš krátké.');
    await db.update(users).set({ username, updatedAt: new Date() }).where(eq(users.id, user.id));
    if (checked(fd, 'subscribe')) {
      await db
        .insert(newsletterSubscribers)
        .values({ email: user.email, userId: user.id, isActive: true })
        .onConflictDoUpdate({
          target: newsletterSubscribers.email,
          set: { userId: user.id, isActive: true, updatedAt: new Date() },
        });
      cookies.set('mtg_nl', '1', { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365, secure: cookieSecure() });
    } else {
      await db
        .delete(newsletterSubscribers)
        .where(
          or(
            eq(newsletterSubscribers.userId, user.id),
            eq(newsletterSubscribers.email, user.email),
          ),
        );
      cookies.delete('mtg_nl', { path: '/' });
    }
    return redirect(withQuery('/ucet', 'saved', 'Změny jsou uložené.'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Změny se nepodařilo uložit.';
    return redirect(withQuery('/ucet', 'error', message));
  }
};
