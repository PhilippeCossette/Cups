import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// Load .env so the tests can see DATABASE_URL_TEST.
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  // A separate config from vite.config.ts on purpose: tests don't need the
  // TanStack Start / React / Tailwind plugins, only the "#/..." path alias.
  resolve: { tsconfigPaths: true },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Checks the test DB URL and applies migrations once, before any test file runs.
    globalSetup: ['./tests/global-setup.ts'],
    env: {
      // 🔒 Inside tests, the app's `db` client points at the TEST branch, never main.
      DATABASE_URL: process.env.DATABASE_URL_TEST ?? '',
      // A fixed, test-only secret (never the real one) and address for Better Auth.
      BETTER_AUTH_SECRET: 'test-only-secret-not-used-anywhere-else-0123456789',
      BETTER_AUTH_URL: 'http://localhost:3000',
      // 🔒 Tests never talk to Stripe: no keys, so any accidental call fails loudly
      // (BillingConfigError) instead of creating customers in your Stripe account.
      STRIPE_SECRET_KEY: '',
      STRIPE_WEBHOOK_SECRET: '',
      STRIPE_PRICE_ID: '',
    },
    // Test files share one database, so run them one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
})
