import { inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, db } from '#/server/db/index'
import { cafes, memberProgress, members, rewardPrograms, stampEvents } from '#/server/db/schema'
import { forCafe } from '#/server/db/tenant'
import { SEED_CAFES, seed, type SeedSummary } from '../scripts/seed-lib.ts'

const slugs = SEED_CAFES.map((c) => c.slug)
let summary: SeedSummary[]

async function deleteSeedCafes() {
  await db.delete(cafes).where(inArray(cafes.slug, slugs))
}

beforeAll(async () => {
  await deleteSeedCafes()
  await seed()
  summary = await seed() // twice on purpose: must not create duplicates
})

afterAll(async () => {
  await deleteSeedCafes()
  await closeDb()
})

describe('seed', () => {
  it('is safe to re-run: one café per slug, no duplicate programs or members', async () => {
    const rows = await db.select().from(cafes).where(inArray(cafes.slug, slugs))
    expect(rows).toHaveLength(SEED_CAFES.length)

    for (const expected of SEED_CAFES) {
      const s = summary.find((x) => x.slug === expected.slug)
      expect(s).toBeDefined()
      const cafeDb = forCafe(s!.cafeId)
      expect(await cafeDb.select(rewardPrograms)).toHaveLength(expected.programs.length)
      expect(await cafeDb.select(members)).toHaveLength(expected.members.length)
    }
  })

  it('cached progress matches the stamp ledger', async () => {
    for (const s of summary) {
      const cafeDb = forCafe(s.cafeId)
      const events = await cafeDb.select(stampEvents)
      for (const p of await cafeDb.select(memberProgress)) {
        const ledger = events
          .filter((e) => e.memberId === p.memberId && e.programId === p.programId)
          .reduce((sum, e) => sum + e.amount, 0)
        expect(p.count).toBe(ledger)
      }
    }
  })

  it('the two cafés really are different and separate', async () => {
    const [a, b] = summary
    const cafeA = await forCafe(a!.cafeId).getCafe()
    const cafeB = await forCafe(b!.cafeId).getCafe()
    expect(cafeA?.theme.primary).not.toBe(cafeB?.theme.primary)
    expect(cafeA?.copy.clubName).not.toBe(cafeB?.copy.clubName)

    const phonesA = (await forCafe(a!.cafeId).select(members)).map((m) => m.phone)
    const phonesB = (await forCafe(b!.cafeId).select(members)).map((m) => m.phone)
    expect(phonesA.filter((p) => phonesB.includes(p))).toEqual([])
  })
})
