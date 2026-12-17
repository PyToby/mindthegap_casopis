import { env } from '../lib/env';
import { normalizeDbUrl } from '../lib/dbUrl';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

const rawConnectionString =
  env('DATABASE_URL') ?? 'postgres://mindthegap:mindthegap@localhost:5432/mindthegap';
const connectionString = normalizeDbUrl(rawConnectionString);

const globalForDb = globalThis as unknown as { __mtgPool?: pg.Pool };

export const pool =
  globalForDb.__mtgPool ??
  new pg.Pool({
    connectionString,
    max: Number(env('DATABASE_POOL_MAX') ?? 10),
  });

globalForDb.__mtgPool = pool;

export const db = drizzle(pool, { schema });
export { schema };
