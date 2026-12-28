import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { newsletterSubscribers } from '../../../db/schema';
import { field, readFormData, withQuery } from '../../../lib/forms';

/** Cancel the subscription after the user clicks the unsubscribe button. */
export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  try {
    const fd = await readFormData(request, 8 * 1024);
    const token = field(fd, 'token');
    const sub = token
      ? (
          await db
            .select({ id: newsletterSubscribers.id })
            .from(newsletterSubscribers)
            .where(eq(newsletterSubscribers.unsubscribeToken, token))
            .limit(1)
        )[0]
      : undefined;
    if (!sub) throw new Error('Odkaz pro odhlášení není platný.');
    await db
      .update(newsletterSubscribers)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(newsletterSubscribers.id, sub.id));
    cookies.delete('mtg_nl', { path: '/' });
    return redirect(
      withQuery(
        '/',
        'ok',
        'Odběr newsletteru je zrušený. Týdenní e-maily už ti nebudou chodit.',
        '#odber',
      ),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Odhlášení se nepodařilo.';
    return redirect(withQuery('/odhlaseni-odberu', 'error', message));
  }
};
