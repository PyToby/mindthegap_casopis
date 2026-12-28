import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { newsletterSubscribers } from '../../../db/schema';
import { cookieSecure } from '../../../lib/auth';
import { field, readFormData, withQuery } from '../../../lib/forms';
import { consumeEmailToken, newToken } from '../../../lib/tokens';

/**
 * Activate the subscription after the user clicks the confirm button.
 * The token is used up here, not when the link is opened, so mail scanners cannot break the link.
 */
export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  try {
    const fd = await readFormData(request, 8 * 1024);
    const token = field(fd, 'token');
    const row = await consumeEmailToken('newsletter_confirm', token);
    if (!row) throw new Error('Odkaz je neplatný nebo vypršel. Přihlas se k odběru znovu.');
    const sub = (
      await db
        .select({ id: newsletterSubscribers.id, unsubscribeToken: newsletterSubscribers.unsubscribeToken })
        .from(newsletterSubscribers)
        .where(eq(newsletterSubscribers.email, row.email))
        .limit(1)
    )[0];
    if (!sub) throw new Error('Odběr už neexistuje. Přihlas se k odběru znovu.');
    await db
      .update(newsletterSubscribers)
      .set({
        isActive: true,
        unsubscribeToken: sub.unsubscribeToken ?? newToken(),
        updatedAt: new Date(),
      })
      .where(eq(newsletterSubscribers.id, sub.id));
    cookies.set('mtg_nl', '1', {
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
      secure: cookieSecure(),
    });
    return redirect(
      withQuery(
        '/',
        'ok',
        sub.unsubscribeToken === null
          ? 'Odběr newsletteru je potvrzený. Díky!'
          : 'Odběr newsletteru už je aktivní. Díky!',
        '#odber',
      ),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Potvrzení odběru se nepodařilo.';
    return redirect(withQuery('/potvrzeni-odberu', 'error', message));
  }
};
