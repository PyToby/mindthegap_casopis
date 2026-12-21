import type { APIRoute } from 'astro';
import { count, eq } from 'drizzle-orm';
import { db } from '../../../db';
import { newsletterSubscribers, users } from '../../../db/schema';
import { cookieSecure, createSession, hashPassword, newRecoveryCode } from '../../../lib/auth';
import { findGrantRole } from '../../../lib/admins';
import { checked, field, isEmail, withQuery } from '../../../lib/forms';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const fd = await request.formData();
  const nextStep = field(fd, 'next');
  const back = `/registrace${nextStep ? `/${encodeURIComponent(nextStep)}` : ''}`;
  try {
    const email = field(fd, 'email').toLowerCase();
    const username = field(fd, 'username');
    const pass = field(fd, 'pass');
    const pass2 = field(fd, 'pass2');
    if (!isEmail(email)) throw new Error('Zadej platný e-mail.');
    if (username.length < 2 || username.length > 45) throw new Error('Jméno je příliš krátké.');
    if (pass.length < 8) throw new Error('Heslo musí mít aspoň 8 znaků.');
    if (pass !== pass2) throw new Error('Hesla se neshodují.');
    if (!checked(fd, 'consent')) throw new Error('Potvrď souhlas se zpracováním údajů.');
    const existing = (await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1))[0];
    if (existing) throw new Error('E-mail už má účet.');
    const total = (await db.select({ n: count() }).from(users))[0]?.n ?? 0;
    const granted = await findGrantRole(email);
    const role = granted ?? (total === 0 ? 'admin' : null);
    const recoveryCode = newRecoveryCode();
    const [row] = await db
      .insert(users)
      .values({
        email,
        username,
        passwordHash: await hashPassword(pass),
        recoveryCodeHash: await hashPassword(recoveryCode),
        isAdmin: role != null,
        adminRole: role,
      })
      .returning({ id: users.id });
    await db
      .insert(newsletterSubscribers)
      .values({ email, userId: row.id, isActive: false })
      .onConflictDoUpdate({
        target: newsletterSubscribers.email,
        set: { userId: row.id, updatedAt: new Date() },
      });
    await createSession(row.id, cookies);
    cookies.set('mtg_recovery', recoveryCode, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 120,
      secure: cookieSecure(),
    });
    return redirect('/ucet');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Registrace se nepodařila.';
    return redirect(withQuery(back, 'error', message));
  }
};

export const GET: APIRoute = ({ redirect }) => redirect('/registrace');
