import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { siteOrigin } from '../../../lib/env';
import { field, isEmail, readFormData, withQuery } from '../../../lib/forms';
import { sendResetPasswordEmail } from '../../../lib/mail';
import { rateKey, rateLimit } from '../../../lib/rateLimit';
import {
  createEmailToken,
  deleteEmailTokens,
  findValidEmailTokenForEmail,
  RESET_TTL_MS,
} from '../../../lib/tokens';

/** Repeated reset requests in this window reuse the link that was already sent. */
const RESET_RESEND_COOLDOWN_MS = 60_000;

const RECOVER_WINDOW_MS = 15 * 60_000;
const RECOVER_IP_LIMIT = 15;
const RECOVER_EMAIL_LIMIT = 5;
const TOO_MANY = 'Příliš mnoho pokusů. Zkus to za chvíli.';
const SENT_MESSAGE = 'Pokud má e-mail účet, poslali jsme na něj odkaz pro obnovu hesla. Odkaz platí 1 hodinu.';

/** Ask for a password reset link. The link goes to /obnova-hesla and expires in 1 hour. */
export const POST: APIRoute = async ({ request, locals, redirect, url }) => {
  if (!(await rateLimit(rateKey(locals.clientIp, 'recover-ip'), RECOVER_IP_LIMIT, RECOVER_WINDOW_MS))) {
    return redirect(withQuery('/obnova', 'error', TOO_MANY));
  }
  try {
    const fd = await readFormData(request, 16 * 1024);
    const email = field(fd, 'email').toLowerCase();
    if (!isEmail(email)) throw new Error('Zadej platný e-mail.');
    if (!(await rateLimit(rateKey(locals.clientIp, 'recover-email', email), RECOVER_EMAIL_LIMIT, RECOVER_WINDOW_MS))) {
      throw new Error(TOO_MANY);
    }
    const user = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
    if (user) {
      const pending = await findValidEmailTokenForEmail('reset', email);
      const recentlySent =
        pending != null && Date.now() - pending.createdAt.getTime() < RESET_RESEND_COOLDOWN_MS;
      if (!recentlySent) {
        const origin = siteOrigin(url.origin);
        const token = await createEmailToken('reset', email, RESET_TTL_MS);
        const resetUrl = `${origin}/obnova-hesla?token=${encodeURIComponent(token)}`;
        try {
          await sendResetPasswordEmail({ to: email, name: user.username, resetUrl, siteUrl: origin });
        } catch (err) {
          await deleteEmailTokens('reset', email);
          console.error('E-mail pro obnovu hesla se nepodařilo odeslat:', err);
          throw new Error('E-mail se nepodařilo odeslat. Zkus to za chvíli.');
        }
      }
    }
    return redirect(withQuery('/obnova', 'ok', SENT_MESSAGE));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Obnova hesla se nepodařila.';
    return redirect(withQuery('/obnova', 'error', message));
  }
};
