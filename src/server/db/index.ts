/**
 * ⚠️ RAW DATABASE CLIENT: NOT FOR APP CODE.
 *
 * This client can read and write EVERY café's data. In app code, always use
 * `forCafe(cafeId)` from `./tenant.ts`, which scopes every query to one café.
 *
 * Allowed importers: `src/server/db/tenant.ts` only (enforced by
 * tests/no-raw-db-imports.test.ts). Tests and migration scripts outside `src/` may use it too.
 */
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema.ts'

const url = process.env.DATABASE_URL
if (!url) {
  throw new Error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.')
}

// postgres.js opens real TCP connections (Node runtime only, not edge).
// The pool stays small because serverless hosts run many short-lived instances.
const max = Number(process.env.DATABASE_POOL_MAX ?? 5)
const client = postgres(url, { max, onnotice: () => {} })

export const db = drizzle(client, { schema })

export type Database = typeof db

/** Closes the connection pool (used by tests and scripts so the process can exit). */
export async function closeDb() {
  await client.end()
}
