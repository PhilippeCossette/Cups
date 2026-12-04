/**
 * Seeds the demo cafés into the database in DATABASE_URL.
 * Run with: npm run db:seed   (safe to run several times)
 *
 * Node 22.18+ runs this TypeScript file directly (no build step, no extra package).
 * That's why imports here and in src/server/db/ end with `.ts`.
 */
import { closeDb } from '../src/server/db/index.ts'
import { seed } from './seed-lib.ts'

try {
  const summary = await seed()
  console.table(summary)
  console.log('✔ Seed done. Open http://localhost:3000/c/sacre-coeur once the customer app exists.')
} catch (error) {
  console.error('✖ Seed failed:', error)
  process.exitCode = 1
} finally {
  await closeDb()
}
