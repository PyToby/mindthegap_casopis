import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { cookieSecure, createSession, hashPassword, newRecoveryCode, verifyPassword } from '../../../lib/auth';
import { field, isEmail, withQuery } from '../../../lib/forms';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const fd = await request.formData();
  try {
    const email = field(fd, 'email').toLowerCase();
    const code = field(fd, 'code');
    const pass = field(fd, 'pass');
    const pass2 = field(fd, 'pass2');
    if (!isEmail(email)) throw new Error('Zadej platný e-mail.');
    if (pass.length < 8) throw new Error('Heslo musí mít aspoň 8 znaků.');
    if (pass !== pass2) throw new Error('Hesla se neshodují.');
    const user = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
    if (!user || !user.recoveryCodeHash || !(await verifyPassword(code, user.recoveryCodeHash))) {
      throw new Error('Neplatný e-mail nebo kód.');
    }
    const recoveryCode = newRecoveryCode();
    await db
      .update(users)
      .set({
        passwordHash: await hashPassword(pass),
        recoveryCodeHash: await hashPassword(recoveryCode),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
    await createSession(user.id, cookies);
    cookies.set('mtg_recovery', recoveryCode, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 120,
      secure: cookieSecure(),
    });
    return redirect('/ucet');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Obnova hesla se nepodařila.';
    return redirect(withQuery('/obnova', 'error', message));
  }
};
