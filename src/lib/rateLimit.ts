import { sql } from 'drizzle-orm';
import { db } from '../db';

/**
 * Fixed-window rate limiter stored in PostgreSQL.
 * Returns true when the action is allowed, false when the limit is reached.
 * One statement checks and increments the counter, so it works across processes
 * and Cloudflare Workers instances.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const resetAt = new Date(Date.now() + windowMs);
  const result = await db.execute(sql`
    insert into rate_limits ("key", "count", "reset_at")
    values (${key}, 1, ${resetAt})
    on conflict ("key") do update set
      "count" = case when rate_limits."reset_at" <= now() then 1 else rate_limits."count" + 1 end,
      "reset_at" = case when rate_limits."reset_at" <= now() then excluded."reset_at" else rate_limits."reset_at" end
    returning "count" <= ${limit} as allowed
  `);
  if (Math.random() < 0.01) {
    pruneRateLimits().catch(() => {});
  }
  const rows = (result as unknown as { rows?: { allowed: boolean }[] }).rows ?? [];
  return rows[0]?.allowed === true;
}

/** Remove old counters now and then so the table stays small. */
export async function pruneRateLimits(): Promise<void> {
  await db.execute(sql`delete from rate_limits where reset_at < now() - interval '1 day'`);
}

/** Build a key from the client IP address and an optional subject (e.g. e-mail). */
export function rateKey(request: Request, scope: string, subject = ''): string {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'local';
  return `${scope}:${ip}:${subject}`;
}
