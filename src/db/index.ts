import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { normalizeDbUrl } from '../lib/dbUrl';
import { env, IS_CLOUDFLARE } from '../lib/env';
import * as schema from './schema';

const DEFAULT_DB_URL = 'postgres://mindthegap:mindthegap@localhost:5432/mindthegap';

type Database = NodePgDatabase<typeof schema>;

function dbUrl(): string {
  return normalizeDbUrl(env('DATABASE_URL') ?? DEFAULT_DB_URL);
}

type HyperdriveBinding = { connectionString?: string };

/**
 * Cloudflare Workers: read the connection string from the HYPERDRIVE binding.
 * `cloudflare:workers` only exists inside Workers, so the module name is kept
 * in a variable and the import runs only in the Cloudflare build.
 */
async function cloudflareDbUrl(): Promise<string | undefined> {
  try {
    const moduleName = 'cloudflare:workers';
    const cf = (await import(/* @vite-ignore */ moduleName)) as {
      env?: { HYPERDRIVE?: HyperdriveBinding };
    };
    return cf.env?.HYPERDRIVE?.connectionString;
  } catch {
    return undefined;
  }
}

async function workerDbUrl(): Promise<string> {
  return normalizeDbUrl((await cloudflareDbUrl()) ?? env('DATABASE_URL') ?? DEFAULT_DB_URL);
}

type NodeGlobals = { __mtgPool?: pg.Pool; __mtgDb?: Database };
const globalForDb = globalThis as unknown as NodeGlobals;

/**
 * Node adapter: one shared connection pool for the whole process.
 * Created lazily so the environment is read at request/script time.
 */
function createNodeDb(): Database {
  if (!globalForDb.__mtgDb) {
    globalForDb.__mtgPool = new pg.Pool({
      connectionString: dbUrl(),
      max: Number(env('DATABASE_POOL_MAX') ?? 10),
    });
    globalForDb.__mtgDb = drizzle(globalForDb.__mtgPool, { schema });
  }
  return globalForDb.__mtgDb;
}

/**
 * Cloudflare Workers: a socket belongs to one request and cannot be reused by
 * another request. Each request gets its own pg Client through withRequestDb().
 */
const requestDb = new AsyncLocalStorage<Database>();

function activeDb(): Database {
  if (IS_CLOUDFLARE) {
    const current = requestDb.getStore();
    if (!current) throw new Error('Databázové spojení pro tento požadavek není otevřené.');
    return current;
  }
  return createNodeDb();
}

export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const target = activeDb() as unknown as Record<PropertyKey, unknown>;
    const value = target[prop];
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

/**
 * Run a request handler with a database connection.
 *
 * On Node this just runs the handler. On Cloudflare Workers it opens one pg
 * Client for the request and closes it after the response body is sent.
 * Astro streams pages, so the client must stay open until the stream ends.
 */
export async function withRequestDb(fn: () => Promise<Response>): Promise<Response> {
  if (!IS_CLOUDFLARE) return fn();

  const client = new pg.Client({ connectionString: await workerDbUrl() });
  try {
    await client.connect();
  } catch (err) {
    await client.end().catch(() => {});
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Připojení k databázi selhalo. Zkontroluj Hyperdrive binding HYPERDRIVE nebo tajný klíč DATABASE_URL ve Workeru (${reason}).`,
      { cause: err },
    );
  }

  const database = drizzle(client, { schema });
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await client.end().catch(() => {});
  };

  let response: Response;
  try {
    response = await requestDb.run(database, fn);
  } catch (err) {
    await close();
    throw err;
  }

  if (!response.body || response.status === 204 || response.status === 304) {
    await close();
    return response;
  }

  const reader = response.body.getReader();
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      return requestDb.run(database, async () => {
        try {
          const { done, value } = await reader.read();
          if (done) {
            await close();
            controller.close();
            return;
          }
          controller.enqueue(value);
        } catch (err) {
          await close();
          controller.error(err);
        }
      });
    },
    cancel(reason) {
      return requestDb.run(database, async () => {
        await reader.cancel(reason).catch(() => {});
        await close();
      });
    },
  });

  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/**
 * Run a background job with a database connection.
 * Node uses the shared pool. Cloudflare opens one pg Client for the job and closes it after.
 */
export async function runWithDb<T>(fn: () => Promise<T>): Promise<T> {
  if (!IS_CLOUDFLARE) return fn();
  const client = new pg.Client({ connectionString: await workerDbUrl() });
  try {
    await client.connect();
  } catch (err) {
    await client.end().catch(() => {});
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Připojení k databázi selhalo. Zkontroluj Hyperdrive binding HYPERDRIVE nebo tajný klíč DATABASE_URL ve Workeru (${reason}).`,
      { cause: err },
    );
  }
  try {
    return await requestDb.run(drizzle(client, { schema }), fn);
  } finally {
    await client.end().catch(() => {});
  }
}

/** Close the Node pool (used by scripts such as db:seed and setAdmins). */
export async function closeDb(): Promise<void> {
  const pool = globalForDb.__mtgPool;
  globalForDb.__mtgPool = undefined;
  globalForDb.__mtgDb = undefined;
  if (pool) await pool.end();
}

export { schema };
