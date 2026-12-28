import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { users } from '../../../db/schema';
import { createSession, deleteUserSessions, hashPassword } from '../../../lib/auth';
import { field, readFormData, withQuery } from '../../../lib/forms';
import { rateKey, rateLimit } from '../../../lib/rateLimit';
import { consumeEmailToken, deleteEmailTokens } from '../../../lib/tokens';

const RESET_WINDOW_MS = 15 * 60_000;
const RESET_IP_LIMIT = 20;
const TOO_MANY = 'Příliš mnoho pokusů. Zkus to za chvíli.';

/** Set a new password from a reset link. The token works once and expires in 1 hour. */
export const POST: APIRoute = async ({ request, locals, cookies, redirect }) => {
  let token = '';
  if (!(await rateLimit(rateKey(locals.clientIp, 'reset-ip'), RESET_IP_LIMIT, RESET_WINDOW_MS))) {
    return redirect(withQuery('/obnova', 'error', TOO_MANY));
  }
  try {
    const fd = await readFormData(request, 16 * 1024);
    token = field(fd, 'token');
    const pass = field(fd, 'pass');
    const pass2 = field(fd, 'pass2');
    if (pass.length < 8) throw new Error('Heslo musí mít aspoň 8 znaků.');
    if (pass.length > 128) throw new Error('Heslo může mít nejvýš 128 znaků.');
    if (pass !== pass2) throw new Error('Hesla se neshodují.');
    const row = await consumeEmailToken('reset', token);
    if (!row) throw new Error('Odkaz je neplatný nebo vypršel.');
    const user = (await db.select().from(users).where(eq(users.email, row.email)).limit(1))[0];
    if (!user) throw new Error('Účet s tímto e-mailem neexistuje.');
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(pass), updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await deleteEmailTokens('reset', row.email);
    await deleteUserSessions(user.id);
    await createSession(user.id, cookies);
    return redirect(withQuery('/ucet', 'ok', 'Heslo je změněné. Všechna starší přihlášení jsou odhlášená.'));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Heslo se nepodařilo změnit.';
    if (!token) return redirect(withQuery('/obnova', 'error', message));
    return redirect(
      `/obnova-hesla?token=${encodeURIComponent(token)}&error=${encodeURIComponent(message)}`,
    );
  }
};
