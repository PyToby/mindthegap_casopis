import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { hashPassword, verifyPassword } from '../../../lib/auth';
import { siteOrigin } from '../../../lib/env';
import { checked, field, isEmail, readFormData, withQuery } from '../../../lib/forms';
import { sendConfirmEmail } from '../../../lib/mail';
import { rateKey, rateLimit } from '../../../lib/rateLimit';
import {
  createEmailToken,
  deleteEmailTokens,
  findValidEmailTokenForEmail,
  REGISTER_TTL_MS,
} from '../../../lib/tokens';

const REGISTER_HOUR_MS = 60 * 60_000;
const REGISTER_DAY_MS = 24 * 60 * 60_000;
const REGISTER_HOURLY_LIMIT = 2;
const REGISTER_DAILY_LIMIT = 4;
const TOO_MANY_HOUR = 'Příliš mnoho pokusů. Zkus to za hodinu.';
const TOO_MANY_DAY = 'Příliš mnoho pokusů. Zkus to zítra.';

/**
 * Registration does not create the account yet.
 * It stores the data for 1 hour and sends a confirmation link.
 * The account is created when the user opens the link (see /potvrzeni-emailu).
 */
export const POST: APIRoute = async ({ request, locals, redirect, url }) => {
  if (locals.user) return redirect('/ucet');
  let back = '/registrace';
  let email = '';
  try {
    const fd = await readFormData(request, 16 * 1024);
    const nextStep = field(fd, 'next');
    back = `/registrace${nextStep ? `/${encodeURIComponent(nextStep)}` : ''}`;
    // Hard limits: 2 requests per hour and 4 per day, for each IP and each e-mail address.
    if (!(await rateLimit(rateKey(locals.clientIp, 'register-ip-hour'), REGISTER_HOURLY_LIMIT, REGISTER_HOUR_MS))) {
      throw new Error(TOO_MANY_HOUR);
    }
    if (!(await rateLimit(rateKey(locals.clientIp, 'register-ip-day'), REGISTER_DAILY_LIMIT, REGISTER_DAY_MS))) {
      throw new Error(TOO_MANY_DAY);
    }
    email = field(fd, 'email').toLowerCase();
    const username = field(fd, 'username');
    const pass = field(fd, 'pass');
    const pass2 = field(fd, 'pass2');
    if (!isEmail(email)) throw new Error('Zadej platný e-mail.');
    // E-mail limits use the address alone, so changing the IP does not get around them.
    if (!(await rateLimit(`register-email-hour:${email}`, REGISTER_HOURLY_LIMIT, REGISTER_HOUR_MS))) {
      throw new Error(TOO_MANY_HOUR);
    }
    if (!(await rateLimit(`register-email-day:${email}`, REGISTER_DAILY_LIMIT, REGISTER_DAY_MS))) {
      throw new Error(TOO_MANY_DAY);
    }
    if (username.length < 2 || username.length > 45) throw new Error('Jméno je příliš krátké.');
    if (pass.length < 8) throw new Error('Heslo musí mít aspoň 8 znaků.');
    if (pass.length > 128) throw new Error('Heslo může mít nejvýš 128 znaků.');
    if (pass !== pass2) throw new Error('Hesla se neshodují.');
    if (!checked(fd, 'consent')) throw new Error('Potvrď souhlas se zpracováním údajů.');
    const existing = (
      await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
    )[0];
    if (existing) throw new Error('E-mail už má účet. Přihlas se.');
    // Same form sent twice: the first e-mail is still valid, so do not send another one.
    const pending = await findValidEmailTokenForEmail('register', email);
    const pendingPayload = (pending?.payload ?? null) as {
      username?: string;
      passwordHash?: string;
    } | null;
    if (
      pendingPayload?.username === username &&
      pendingPayload.passwordHash &&
      (await verifyPassword(pass, pendingPayload.passwordHash))
    ) {
      return redirect(`/registrace/odeslano?email=${encodeURIComponent(email)}`);
    }
    const origin = siteOrigin(url.origin);
    const token = await createEmailToken('register', email, REGISTER_TTL_MS, {
      username,
      passwordHash: await hashPassword(pass),
      next: nextStep,
    });
    const confirmUrl = `${origin}/potvrzeni-emailu?token=${encodeURIComponent(token)}`;
    try {
      await sendConfirmEmail({ to: email, name: username, confirmUrl, siteUrl: origin });
    } catch (err) {
      await deleteEmailTokens('register', email);
      console.error('Potvrzovací e-mail se nepodařilo odeslat:', err);
      throw new Error('Potvrzovací e-mail se nepodařilo odeslat. Zkus to za chvíli.');
    }
    return redirect(`/registrace/odeslano?email=${encodeURIComponent(email)}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Registrace se nepodařila.';
    return redirect(withQuery(back, 'error', message));
  }
};

export const GET: APIRoute = ({ redirect }) => redirect('/registrace');
