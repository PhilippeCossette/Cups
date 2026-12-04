import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// Node 22 can read .env files itself, so we don't need the dotenv package.
if (existsSync('.env')) process.loadEnvFile('.env')

const url = process.env.DATABASE_URL
if (!url) {
  throw new Error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.')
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
