import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { createSession, linkNewsletter, verifyPassword } from '../../../lib/auth';
import { asAdminRole, syncRoleFromGrant } from '../../../lib/admins';
import { field, safeNext, withQuery } from '../../../lib/forms';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const fd = await request.formData();
  const nextStep = field(fd, 'next');
  const back = `/prihlasit${nextStep ? `/${encodeURIComponent(nextStep)}` : ''}`;
  try {
    const email = field(fd, 'email').toLowerCase();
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
