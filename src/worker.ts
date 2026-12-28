import { handle } from '@astrojs/cloudflare/handler';
import { runWithDb } from './db';
import { generateTermDraft, pragueHour, TERM_DRAFT_HOUR } from './lib/termDraft';

type HandleArgs = Parameters<typeof handle>;
type WaitContext = { waitUntil(promise: Promise<unknown>): void };

/**
 * Cloudflare Worker entry. Handles HTTP requests with the Astro adapter handler
 * and creates the daily AI glossary draft from the cron trigger.
 *
 * The cron in wrangler.jsonc fires at 04:00 and 05:00 UTC. 06:00 in Prague is
 * 04:00 UTC in summer time and 05:00 UTC in winter time, so the handler checks
 * the Prague hour and skips the run that is not at 06:00 local time.
 */
export default {
  async fetch(request: Request, env: HandleArgs[1], ctx: HandleArgs[2]) {
    return handle(request, env, ctx);
  },
  async scheduled(
    controller: { scheduledTime: number; cron?: string },
    _env: HandleArgs[1],
    ctx: WaitContext,
  ) {
    if (pragueHour(controller.scheduledTime) !== TERM_DRAFT_HOUR) return;
    ctx.waitUntil(
      runWithDb(async () => {
        try {
          const draft = await generateTermDraft();
          console.log(`AI term draft created: ${draft.title} (${draft.area}), draft #${draft.id}`);
        } catch (err) {
          console.error('AI term draft failed:', err instanceof Error ? err.message : err);
        }
      }),
    );
  },
};
