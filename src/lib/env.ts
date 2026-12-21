import 'dotenv/config';
import { getEnv } from 'astro/env/runtime';

declare const __IS_CLOUDFLARE__: boolean | undefined;

/** True in the Cloudflare Workers build; false in the Node build and plain Node scripts. */
export const IS_CLOUDFLARE =
  typeof __IS_CLOUDFLARE__ !== 'undefined' && __IS_CLOUDFLARE__ === true;

/**
 * Read an environment variable from the active runtime.
 *
 * Astro's Node adapter uses `process.env` (with `.env` loaded by dotenv).
 * Astro's Cloudflare adapter provides a getter that reads Worker variables
 * and secrets from the `cloudflare:workers` env object.
 * Plain Node scripts (tsx) fall back to `process.env`.
 */
export function env(name: string): string | undefined {
  return getEnv(name) ?? process.env[name];
}
