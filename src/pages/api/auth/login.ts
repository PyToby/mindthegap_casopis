import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { createSession, linkNewsletter, verifyPassword } from '../../../lib/auth';
import { asAdminRole, syncRoleFromGrant } from '../../../lib/admins';
import { field, readFormData, safeNext, withQuery } from '../../../lib/forms';
import { rateKey, rateLimit } from '../../../lib/rateLimit';

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_IP_LIMIT = 20;
const LOGIN_EMAIL_LIMIT = 8;
const TOO_MANY = 'Příliš mnoho pokusů. Zkus to za chvíli.';

export const POST: APIRoute = async ({ request, locals, cookies, redirect }) => {
  let nextStep = '';
  let back = '/prihlasit';
  if (!(await rateLimit(rateKey(locals.clientIp, 'login-ip'), LOGIN_IP_LIMIT, LOGIN_WINDOW_MS))) {
    return redirect(withQuery(back, 'error', TOO_MANY));
  }
  try {
    const fd = await readFormData(request, 16 * 1024);
    nextStep = field(fd, 'next');
    back = `/prihlasit${nextStep ? `/${encodeURIComponent(nextStep)}` : ''}`;
    const email = field(fd, 'email').toLowerCase();
    if (!(await rateLimit(rateKey(locals.clientIp, 'login-email', email), LOGIN_EMAIL_LIMIT, LOGIN_WINDOW_MS))) {
      throw new Error(TOO_MANY);
    }
    const pass = field(fd, 'pass');
    const user = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
    if (!user || !(await verifyPassword(pass, user.passwordHash))) {
      throw new Error('E-mail nebo heslo nesouhlasí.');
    }
    await createSession(user.id, cookies);
    await linkNewsletter(user.email, user.id);
    await syncRoleFromGrant(user.email, asAdminRole(user.adminRole));
    return redirect(safeNext(nextStep, '/ucet'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Přihlášení se nepodařilo.';
    return redirect(withQuery(back, 'error', message));
  }
};
