import type { APIRoute } from 'astro';
import { count, eq, sql } from 'drizzle-orm';
import { db } from '../../../db';
import { newsletterSubscribers, users } from '../../../db/schema';
import { findGrantRole } from '../../../lib/admins';
import { createSession } from '../../../lib/auth';
import { field, readFormData, safeNext, withQuery } from '../../../lib/forms';
import { consumeEmailToken } from '../../../lib/tokens';

/**
 * Create the account after the user clicks the confirm button.
 * The token is used up here, not when the link is opened, so mail scanners cannot break the link.
 */
export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  try {
    const fd = await readFormData(request, 8 * 1024);
    const token = field(fd, 'token');
    const row = await consumeEmailToken('register', token);
    if (!row) throw new Error('Odkaz je neplatný nebo vypršel. Založ účet znovu.');
    const payload = (row.payload ?? {}) as {
      username?: string;
      passwordHash?: string;
      next?: string;
    };
    if (!payload.username || !payload.passwordHash) {
      throw new Error('Odkaz je neplatný. Založ účet znovu.');
    }
    const existing = (
      await db.select({ id: users.id }).from(users).where(eq(users.email, row.email)).limit(1)
    )[0];
    if (existing) throw new Error('Účet s tímto e-mailem už je potvrzený. Přihlas se.');
    const username = payload.username;
    const passwordHash = payload.passwordHash;
    const granted = await findGrantRole(row.email);
    // Serialize first-user admin promotion so two parallel confirmations cannot both become admin.
    const [created] = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('mtg-first-admin'))`);
      const total = (await tx.select({ n: count() }).from(users))[0]?.n ?? 0;
      const role = granted ?? (total === 0 ? 'admin' : null);
      return tx
        .insert(users)
        .values({
          email: row.email,
          username,
          passwordHash,
          isAdmin: role != null,
          adminRole: role,
        })
        .returning({ id: users.id });
    });
    await db
      .insert(newsletterSubscribers)
      .values({ email: row.email, userId: created.id, isActive: false })
      .onConflictDoUpdate({
        target: newsletterSubscribers.email,
        set: { userId: created.id, updatedAt: new Date() },
      });
    await createSession(created.id, cookies);
    return redirect(
      withQuery(
        safeNext(payload.next ?? '', '/ucet'),
        'ok',
        'Účet je potvrzený. Vítej v MIND THE GAP.',
      ),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Potvrzení se nepodařilo.';
    return redirect(withQuery('/potvrzeni-emailu', 'error', message));
  }
};
