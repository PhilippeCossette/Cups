import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// Same migrations as drizzle.config.ts, applied to the TEST Neon branch.
// Used by: npm run db:migrate:test
if (existsSync('.env')) process.loadEnvFile('.env')

const url = process.env.DATABASE_URL_TEST
if (!url) {
  throw new Error('DATABASE_URL_TEST is missing. Add your Neon test branch URL to .env.')
}

export default defineConfig({
  // Our tables + Better Auth's tables (see auth-schema.ts).
  schema: ['./src/server/db/schema.ts', './src/server/db/auth-schema.ts'],
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url },
  strict: true,
  verbose: true,
})
