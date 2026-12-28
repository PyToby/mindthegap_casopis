import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { AstroCookies } from 'astro';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from '../db';
import { newsletterSubscribers, sessions, users } from '../db/schema';
import { env } from './env';
import { asAdminRole, type AdminRole } from './admins';

const scrypt = promisify(scryptCb) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
) => Promise<Buffer>;

export const SESSION_COOKIE = 'mtg_session';
const SESSION_DAYS = 30;
export function cookieSecure(): boolean {
  return import.meta.env.PROD && env('COOKIE_SECURE') !== 'false';
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const hash = (await scrypt(password, salt, 64)).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const derived = await scrypt(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export type SessionUser = {
  id: string;
  email: string;
  username: string;
  adminRole: AdminRole | null;
  isAdmin: boolean;
  subscribed: boolean;
};

export { type AdminRole };

export async function createSession(userId: string, cookies: AstroCookies): Promise<void> {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ token, userId, expiresAt });
  if (Math.random() < 0.05) {
    db.delete(sessions)
      .where(lt(sessions.expiresAt, new Date()))
      .catch(() => {});
  }
  cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: cookieSecure(),
    expires: expiresAt,
  });
}

export async function getSessionUser(cookies: AstroCookies): Promise<SessionUser | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      adminRole: users.adminRole,
      isAdmin: users.isAdmin,
      subscriberId: newsletterSubscribers.id,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(
      newsletterSubscribers,
      and(eq(newsletterSubscribers.email, users.email), eq(newsletterSubscribers.isActive, true)),
    )
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const role = asAdminRole(row.adminRole) ?? (row.isAdmin ? 'admin' : null);
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    adminRole: role,
    isAdmin: role != null,
    subscribed: row.subscriberId != null,
  };
}

export async function linkNewsletter(email: string, userId: string): Promise<void> {
  await db
    .update(newsletterSubscribers)
    .set({ userId, updatedAt: new Date() })
    .where(eq(newsletterSubscribers.email, email.toLowerCase()));
}

export async function destroySession(cookies: AstroCookies): Promise<void> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.token, token));
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Remove every session of a user (used after a password change). */
export async function deleteUserSessions(userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
