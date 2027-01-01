import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../db';
import { newsletterSubscribers, users } from '../../db/schema';
import { cookieSecure } from '../../lib/auth';
import { siteOrigin } from '../../lib/env';
import { checked, field, isEmail, readFormData, safeNext, withQuery } from '../../lib/forms';
import { sendConfirmNewsletterEmail } from '../../lib/mail';
import { rateKey, rateLimit } from '../../lib/rateLimit';
import {
  createEmailToken,
  deleteEmailTokens,
  findValidEmailTokenForEmail,
  NEWSLETTER_CONFIRM_TTL_MS,
  newToken,
} from '../../lib/tokens';

const WINDOW_MS = 15 * 60_000;
const IP_LIMIT = 20;
const EMAIL_LIMIT = 5;
const TOO_MANY = 'Příliš mnoho pokusů. Zkus to za chvíli.';
const SENT = 'Poslali jsme ti potvrzovací e-mail. Otevři odkaz v něm a potvrď odběr.';
const ACTIVE = 'Odběr newsletteru už je aktivní. Díky!';
const SUBSCRIBED = 'Odběr newsletteru je aktivní. Díky!';

/** Newsletter signup: saves the address as inactive and sends a confirmation link. */
export const POST: APIRoute = async ({ request, locals, cookies, redirect, url }) => {
  const json = request.headers.get('x-requested-with') === 'fetch';
  const fail = (message: string, status = 400) => {
    if (json) {
      return new Response(JSON.stringify({ error: message }), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    }
    return redirect(withQuery(safeNext(field(fd, 'next'), '/'), 'error', message, '#odber'));
  };
  const done = (message: string) => {
    if (json) {
      return new Response(JSON.stringify({ ok: true, message }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return redirect(withQuery(safeNext(field(fd, 'next'), '/'), 'ok', message, '#odber'));
  };
  let fd: FormData;
  try {
    fd = await readFormData(request, 8 * 1024);
  } catch {
    if (json) {
      return new Response(JSON.stringify({ error: 'Požadavek je příliš velký.' }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      });
    }
    return redirect(withQuery('/', 'error', 'Požadavek je příliš velký.'));
  }
  const email = field(fd, 'email').toLowerCase();
  if (!isEmail(email)) return fail('Zadej platný e-mail.');
  if (!checked(fd, 'consent')) return fail('Potvrď souhlas s odběrem newsletteru.');
  try {
    if (!(await rateLimit(rateKey(locals.clientIp, 'newsletter-ip'), IP_LIMIT, WINDOW_MS))) {
      return fail(TOO_MANY, 429);
    }
    if (!(await rateLimit(rateKey(locals.clientIp, 'newsletter-email', email), EMAIL_LIMIT, WINDOW_MS))) {
      return fail(TOO_MANY, 429);
    }
    const existing = (
      await db
        .select({ isActive: newsletterSubscribers.isActive })
        .from(newsletterSubscribers)
        .where(eq(newsletterSubscribers.email, email))
        .limit(1)
    )[0];
    if (existing?.isActive) return done(ACTIVE);
    // A signed-in owner already proved this e-mail address. No confirmation e-mail is needed.
    const account = (
      await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
    )[0];
    if (account && locals.user && locals.user.email.toLowerCase() === email) {
      await db
        .insert(newsletterSubscribers)
        .values({
          email,
          userId: account.id,
          isActive: true,
          unsubscribeToken: newToken(),
        })
        .onConflictDoUpdate({
          target: newsletterSubscribers.email,
          set: { userId: account.id, isActive: true, updatedAt: new Date() },
        });
      const saved = (
        await db
          .select({ unsubscribeToken: newsletterSubscribers.unsubscribeToken })
          .from(newsletterSubscribers)
          .where(eq(newsletterSubscribers.email, email))
          .limit(1)
      )[0];
      if (!saved?.unsubscribeToken) {
        await db
          .update(newsletterSubscribers)
          .set({ unsubscribeToken: newToken(), updatedAt: new Date() })
          .where(eq(newsletterSubscribers.email, email));
      }
      cookies.set('mtg_nl', '1', {
        path: '/',
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 365,
        secure: cookieSecure(),
      });
      return done(SUBSCRIBED);
    }
    // Repeated signup in a short window reuses the link that was already sent.
    const pending = await findValidEmailTokenForEmail('newsletter_confirm', email);
    if (pending && Date.now() - pending.createdAt.getTime() < 60_000) return done(SENT);
    const origin = siteOrigin(url.origin);
    const token = await createEmailToken('newsletter_confirm', email, NEWSLETTER_CONFIRM_TTL_MS);
    await db
      .insert(newsletterSubscribers)
      .values({ email, isActive: false })
      .onConflictDoUpdate({
        target: newsletterSubscribers.email,
        set: { isActive: false, updatedAt: new Date() },
      });
    const confirmUrl = `${origin}/potvrzeni-odberu?token=${encodeURIComponent(token)}`;
    try {
      await sendConfirmNewsletterEmail({ to: email, confirmUrl, siteUrl: origin });
    } catch (err) {
      await deleteEmailTokens('newsletter_confirm', email);
      console.error('Potvrzovací e-mail odběru se nepodařilo odeslat:', err);
      return fail('Potvrzovací e-mail se nepodařilo odeslat. Zkus to za chvíli.', 500);
    }
    return done(SENT);
  } catch (err) {
    console.error('Přihlášení k odběru se nepodařilo:', err);
    return fail('Přihlášení k odběru se nepodařilo. Zkus to za chvíli.', 500);
  }
};
