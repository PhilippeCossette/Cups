/** 🔒 The customer app's café loader: right café, public fields only, active programs only. */
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb } from '#/server/db/index'
import { rewardPrograms } from '#/server/db/schema'
import { findCafeBySlug, forCafe } from '#/server/db/tenant'
import { loadPublicCafe } from '#/server/cafe'
import { createCafeFixture, deleteCreatedCafes, one, type CafeFixture } from './helpers'

let A: CafeFixture
let B: CafeFixture
let inactiveProgramId: string

beforeAll(async () => {
  A = await createCafeFixture('pub-a')
  B = await createCafeFixture('pub-b')
  const inactive = one(
    await forCafe(A.cafeId).insert(rewardPrograms, {
      name: 'Ancien programme',
      needed: 5,
      reward: 'Rien',
      active: false,
    }),
  )
  inactiveProgramId = inactive.id
})

afterAll(async () => {
  await deleteCreatedCafes()
  await closeDb()
})

describe('findCafeBySlug', () => {
  it('finds the café with that slug', async () => {
    expect((await findCafeBySlug(A.slug))?.id).toBe(A.cafeId)
  })

  it.each(['no-such-cafe', 'UPPER', '../etc', "x' OR '1'='1", 'a', '', '-bad-', 'a--b'])(
    'returns undefined for an unknown or malformed slug: %j',
    async (slug) => {
      expect(await findCafeBySlug(slug)).toBeUndefined()
    },
  )
})

describe('loadPublicCafe', () => {
  it('returns null for an unknown café', async () => {
    expect(await loadPublicCafe('no-such-cafe')).toBeNull()
  })

  it('returns only public fields (no ids, no organization)', async () => {
    const cafe = await loadPublicCafe(A.slug)
    expect(cafe).not.toBeNull()
    expect(Object.keys(cafe!).sort()).toEqual(
      [
        'copy',
        'features',
        'info',
        'layout',
        'logoUrl',
        'name',
        'programs',
        'slug',
        'status',
        'stampUrl',
        'theme',
      ].sort(),
    )
    expect(JSON.stringify(cafe)).not.toContain(A.cafeId)
  })

  it("returns only this café's active programs", async () => {
    const cafe = await loadPublicCafe(A.slug)
    const ids = cafe!.programs.map((p) => p.id)
    expect(ids).toContain(A.programId)
    expect(ids).not.toContain(inactiveProgramId)
    expect(ids).not.toContain(B.programId)

    const [bProgram] = await forCafe(B.cafeId).select(rewardPrograms, {
      where: eq(rewardPrograms.id, B.programId),
    })
    expect(bProgram).toBeDefined() // B's program exists, it's just not A's
  })

  it('exposes no member data at all', async () => {
    const json = JSON.stringify(await loadPublicCafe(A.slug))
    expect(json).not.toContain(A.memberId)
    expect(json).not.toContain('+1819')
  })
})
