import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from '../db';
import { emailTokens } from '../db/schema';

export type EmailTokenKind = 'register' | 'reset' | 'newsletter_confirm';

/** Links sent from support@mindthegapcasopis.cz (account confirmation, password reset) expire in 1 hour. */
export const REGISTER_TTL_MS = 60 * 60_000;
export const RESET_TTL_MS = 60 * 60_000;
/** Newsletter confirmation is sent from info@mindthegapcasopis.cz and stays valid for 24 hours. */
export const NEWSLETTER_CONFIRM_TTL_MS = 24 * 60 * 60_000;

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type EmailTokenRow = typeof emailTokens.$inferSelect;

/**
 * Create a one-time token for an e-mail address and a flow kind.
 * Older tokens of the same kind for that address stop working.
 */
export async function createEmailToken(
  kind: EmailTokenKind,
  email: string,
  ttlMs: number,
  payload: unknown = null,
): Promise<string> {
  const token = newToken();
  await db.delete(emailTokens).where(and(eq(emailTokens.kind, kind), eq(emailTokens.email, email)));
  await db.insert(emailTokens).values({
    kind,
    email,
    tokenHash: hashToken(token),
    payload: payload ?? null,
    expiresAt: new Date(Date.now() + ttlMs),
  });
  if (Math.random() < 0.05) {
    pruneExpiredEmailTokens().catch(() => {});
  }
  return token;
}

/** Find a valid (unexpired) token without using it up. */
export async function findEmailToken(
  kind: EmailTokenKind,
  token: string,
): Promise<EmailTokenRow | null> {
  const value = token.trim();
  if (!value) return null;
  const rows = await db
    .select()
    .from(emailTokens)
    .where(
      and(
        eq(emailTokens.kind, kind),
        eq(emailTokens.tokenHash, hashToken(value)),
        gt(emailTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** Newest valid token of a kind for an e-mail address, without using it up. */
export async function findValidEmailTokenForEmail(
  kind: EmailTokenKind,
  email: string,
): Promise<EmailTokenRow | null> {
  const rows = await db
    .select()
    .from(emailTokens)
    .where(
      and(eq(emailTokens.kind, kind), eq(emailTokens.email, email), gt(emailTokens.expiresAt, new Date())),
    )
    .orderBy(desc(emailTokens.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Find a valid token and delete it in one statement so the link works only once, even under concurrent requests. */
export async function consumeEmailToken(
  kind: EmailTokenKind,
  token: string,
): Promise<EmailTokenRow | null> {
  const value = token.trim();
  if (!value) return null;
  const rows = await db
    .delete(emailTokens)
    .where(
      and(
        eq(emailTokens.kind, kind),
        eq(emailTokens.tokenHash, hashToken(value)),
        gt(emailTokens.expiresAt, new Date()),
      ),
    )
    .returning();
  return rows[0] ?? null;
}

/** Remove every token of a kind for an e-mail address (used when sending failed). */
export async function deleteEmailTokens(kind: EmailTokenKind, email: string): Promise<void> {
  await db.delete(emailTokens).where(and(eq(emailTokens.kind, kind), eq(emailTokens.email, email)));
}

export async function pruneExpiredEmailTokens(): Promise<void> {
  await db.delete(emailTokens).where(sql`${emailTokens.expiresAt} < now()`);
}
