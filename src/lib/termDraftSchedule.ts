import { and, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db';
import { adminDrafts } from '../db/schema';
import { addDays, DAY_MS, pragueLocalToDate, pragueToday } from './dates';
import { IS_CLOUDFLARE } from './env';
import { rateLimit } from './rateLimit';
import { AI_DRAFT_EMAIL, generateTermDraft, pragueHour, TERM_DRAFT_HOUR } from './termDraft';

/** How often the Node server checks whether the daily draft is due. */
export const TERM_DRAFT_CHECK_INTERVAL_MS = 5 * 60_000;
/** Max generation attempts per day when the AI call fails. */
export const TERM_DRAFT_MAX_ATTEMPTS = 4;
/** Delay after the first request so the timer does not slow that request. */
const START_DELAY_MS = 2_000;

let started = false;
let running = false;

function startOfPragueDay(day: string): Date {
  return pragueLocalToDate(`${day}T00:00`);
}

function doneKey(day: string): string {
  return `term-draft:auto-done:${day}`;
}

/** True when today's auto draft was already created, even if an admin deleted it since. */
async function dailyDraftDone(day: string): Promise<boolean> {
  const result = await db.execute(sql`
    select 1 from rate_limits
    where "key" = ${doneKey(day)} and reset_at > now()
    limit 1
  `);
  const rows = (result as unknown as { rows?: unknown[] }).rows ?? [];
  return rows.length > 0;
}

async function markDailyDraftDone(day: string): Promise<void> {
  const resetAt = startOfPragueDay(addDays(day, 1));
  await db.execute(sql`
    insert into rate_limits ("key", "count", "reset_at")
    values (${doneKey(day)}, 1, ${resetAt})
    on conflict ("key") do update set "count" = 1, "reset_at" = excluded."reset_at"
  `);
}

async function hasAiDraftToday(day: string): Promise<boolean> {
  const rows = await db
    .select({ id: adminDrafts.id })
    .from(adminDrafts)
    .where(
      and(
        eq(adminDrafts.kind, 'term'),
        eq(adminDrafts.createdByEmail, AI_DRAFT_EMAIL),
        gte(adminDrafts.createdAt, startOfPragueDay(day)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Create the daily AI term draft when it is due.
 * Runs after 06:00 Prague time, at most once per day. If the server was not
 * running at 06:00, the first check later that day creates the draft.
 * Failed AI calls are retried up to TERM_DRAFT_MAX_ATTEMPTS times per day.
 */
export async function maybeCreateDailyTermDraft(): Promise<void> {
  if (pragueHour(Date.now()) < TERM_DRAFT_HOUR) return;
  const day = pragueToday();
  if (await dailyDraftDone(day)) return;
  if (await hasAiDraftToday(day)) {
    await markDailyDraftDone(day);
    return;
  }
  const allowed = await rateLimit(`term-draft:auto-attempt:${day}`, TERM_DRAFT_MAX_ATTEMPTS, DAY_MS);
  if (!allowed) return;
  try {
    const draft = await generateTermDraft();
    await markDailyDraftDone(day);
    console.log(`AI term draft created: ${draft.title} (${draft.area}), draft #${draft.id}`);
  } catch (err) {
    console.error('AI term draft failed:', err instanceof Error ? err.message : err);
  }
}

/**
 * Start the in-process daily timer. Used on Node (Rosti), where there is no
 * cron trigger. Cloudflare Workers use the cron in wrangler.jsonc + src/worker.ts.
 */
export function startTermDraftScheduler(): void {
  if (started || IS_CLOUDFLARE) return;
  started = true;
  const tick = () => {
    if (running) return;
    running = true;
    maybeCreateDailyTermDraft()
      .catch((err) =>
        console.error('AI term draft scheduler error:', err instanceof Error ? err.message : err),
      )
      .finally(() => {
        running = false;
      });
  };
  setTimeout(tick, START_DELAY_MS);
  const timer = setInterval(tick, TERM_DRAFT_CHECK_INTERVAL_MS);
  (timer as { unref?: () => void }).unref?.();
}
