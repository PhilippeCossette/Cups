import { existsSync } from 'node:fs'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

/**
 * Runs once before all test files.
 * 1. Refuses to run against anything but a separate test database.
 * 2. Applies the Drizzle migrations so the test DB matches the schema.
 */
export default async function setup() {
  if (existsSync('.env')) process.loadEnvFile('.env')

  const testUrl = process.env.DATABASE_URL_TEST
  if (!testUrl) {
    throw new Error(
      'DATABASE_URL_TEST is missing. Create a "test" branch in Neon and put its ' +
        'connection string in .env (see .env.example). Tests never run against main.',
    )
  }
  if (testUrl === process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL_TEST is the same as DATABASE_URL. Tests write and delete data: ' +
        'point DATABASE_URL_TEST at a separate Neon branch.',
    )
  }

  const client = postgres(testUrl, { max: 1, onnotice: () => {} })
  try {
    await migrate(drizzle(client), { migrationsFolder: './drizzle' })
  } finally {
    await client.end()
  }
}
