/**
 * 🔒 The setup wizard's server logic, against the test database:
 * each save touches only its own café, programs are never stolen from another café,
 * and the settings update can't publish a café or change its link.
 */
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadPublicCafe } from '#/server/cafe'
import { db, closeDb } from '#/server/db/index'
import { cafes, rewardPrograms } from '#/server/db/schema'
import { forCafe } from '#/server/db/tenant'
import {
  finishOnboarding,
  loadOnboarding,
  saveFeatures,
  saveInfo,
  saveLayout,
  savePrograms,
  setLogo,
} from '#/server/onboarding'
import { createPreviewToken } from '#/server/preview-token'
import { testStoredObject, UploadError } from '#/server/storage'
import { createCafeFixture, deleteCreatedCafes, type CafeFixture } from './helpers'

let A: CafeFixture
let B: CafeFixture

/** Raw read of a café row (tests may check the truth directly). */
async function cafeRow(cafeId: string) {
  const [row] = await db.select().from(cafes).where(eq(cafes.id, cafeId))
  return row!
}

/** Every program row of a café, active or not. */
const programsOf = (cafeId: string) => forCafe(cafeId).select(rewardPrograms)

beforeAll(async () => {
  A = await createCafeFixture('onb-a')
  B = await createCafeFixture('onb-b')
  // A is a draft that is still being set up, like a freshly signed-up café.
  await db.update(cafes).set({ status: 'draft', onboardedAt: null }).where(eq(cafes.id, A.cafeId))
})

afterAll(async () => {
  await deleteCreatedCafes()
  await closeDb()
})

describe('loadOnboarding', () => {
  it("returns this café's setup, its programs and a preview link for it", async () => {
    const state = await loadOnboarding(A.cafeId)
    expect(state.slug).toBe(A.slug)
    expect(state.status).toBe('draft')
    expect(state.onboarded).toBe(false)
    expect(state.programs.map((p) => p.id)).toEqual([A.programId])
    expect(state.previewPath).toMatch(new RegExp(`^/${A.slug}\\?preview=`))
  })
})

describe('savePrograms', () => {
  it("never touches another café's program, even when given its id", async () => {
    const before = (await programsOf(B.cafeId))[0]!
    const saved = await savePrograms(A.cafeId, {
      pointsWord: 'grains',
      programs: [{ id: B.programId, name: 'Volé!', needed: 4, reward: 'Rien' }],
    })

    // A got a NEW program (B's id isn't A's, so it's treated as new)...
    expect(saved).toHaveLength(1)
    expect(saved[0]!.id).not.toBe(B.programId)
    // ...and B's program is exactly as it was.
    const after = (await programsOf(B.cafeId))[0]!
    expect(after).toEqual(before)
  })

  it('updates, adds, and DELETES removed programs while the café is a draft', async () => {
    const [first] = await savePrograms(A.cafeId, {
      pointsWord: 'tampons',
      programs: [{ name: 'Carte café', needed: 9, reward: '1 café gratuit' }],
    })
    const saved = await savePrograms(A.cafeId, {
      pointsWord: 'tampons',
      programs: [
        { id: first!.id, name: 'Carte café', needed: 10, reward: '1 grand café' },
        { name: 'Sacs', needed: 5, reward: '1 sac gratuit' },
      ],
    })
    expect(saved[0]).toMatchObject({ id: first!.id, needed: 10, reward: '1 grand café' })

    const rows = await programsOf(A.cafeId)
    expect(rows.map((r) => r.id).sort()).toEqual(saved.map((p) => p.id).sort()) // older ones deleted
    expect((await cafeRow(A.cafeId)).copy.pointsWord).toBe('tampons')
  })

  it('only SWITCHES OFF removed programs once the café is published (stamps are never lost)', async () => {
    await savePrograms(B.cafeId, {
      pointsWord: 'grains',
      programs: [{ name: 'Nouvelle carte', needed: 8, reward: '1 latte' }],
    })
    const old = (await programsOf(B.cafeId)).find((p) => p.id === B.programId)
    expect(old?.active).toBe(false)
    // The member's progress on the old program is still there.
    expect((await loadOnboarding(B.cafeId)).programs.map((p) => p.name)).toEqual(['Nouvelle carte'])
  })

  it('refuses invalid input', async () => {
    await expect(savePrograms(A.cafeId, { pointsWord: '', programs: [] })).rejects.toThrow()
  })
})

describe('settings saves', () => {
  it('saveFeatures changes the page and the News module of this café only', async () => {
    const bBefore = await cafeRow(B.cafeId)
    const layout = await saveFeatures(A.cafeId, ['punchcard', 'news', 'hours'])
    expect(layout.map((b) => b.type)).toEqual(['hero', 'punchcard', 'news', 'hours'])

    const a = await cafeRow(A.cafeId)
    expect(a.layout.map((b) => b.type)).toEqual(['hero', 'punchcard', 'news', 'hours'])
    expect(a.features.news).toBe(true)
    const bAfter = await cafeRow(B.cafeId)
    expect(bAfter.layout).toEqual(bBefore.layout)
    expect(bAfter.features).toEqual(bBefore.features)
  })

  it('saveLayout keeps the News module in step with its block', async () => {
    await saveLayout(A.cafeId, [{ id: 'hero', type: 'hero', variant: 'minimal' }])
    const a = await cafeRow(A.cafeId)
    expect(a.layout).toEqual([{ id: 'hero', type: 'hero', variant: 'minimal' }])
    expect(a.features.news).toBe(false)
  })

  it('saveInfo stores the info on this café only', async () => {
    await saveInfo(A.cafeId, { address: '1 rue des Forges' })
    expect((await cafeRow(A.cafeId)).info).toEqual({ address: '1 rue des Forges' })
    expect((await cafeRow(B.cafeId)).info).toEqual({})
  })

  it('updateCafe can never publish a café, change its link or move it to another organization', async () => {
    const before = await cafeRow(A.cafeId)
    await forCafe(A.cafeId).updateCafe({
      name: 'Nouveau nom',
      // Forced in on purpose: the runtime allowlist must drop them.
      ...({ status: 'active', slug: 'hijacked', id: B.cafeId, organizationId: 'x' } as object),
    })
    const after = await cafeRow(A.cafeId)
    expect(after.name).toBe('Nouveau nom')
    expect(after.status).toBe('draft')
    expect(after.slug).toBe(before.slug)
    expect(after.organizationId).toBe(before.organizationId)
    expect((await cafeRow(B.cafeId)).name).not.toBe('Nouveau nom')
  })

  it('updateCafe can never touch billing: no free publish, no swapped Stripe customer', async () => {
    const before = await cafeRow(A.cafeId)
    await forCafe(A.cafeId).updateCafe({
      name: 'Encore un nom',
      // Forced in on purpose: the runtime allowlist must drop every billing field.
      ...({
        status: 'active',
        stripeCustomerId: 'cus_attacker',
        stripeSubscriptionId: 'sub_attacker',
        subscriptionStatus: 'active',
        subscriptionPeriodEnd: new Date('2099-01-01'),
        subscriptionEventAt: new Date('2099-01-01'),
      } as object),
    })
    const after = await cafeRow(A.cafeId)
    expect(after.name).toBe('Encore un nom')
    expect(after.status).toBe(before.status)
    expect(after.stripeCustomerId).toBe(before.stripeCustomerId)
    expect(after.stripeSubscriptionId).toBe(before.stripeSubscriptionId)
    expect(after.subscriptionStatus).toBe(before.subscriptionStatus)
    expect(after.subscriptionPeriodEnd).toEqual(before.subscriptionPeriodEnd)
    expect(after.subscriptionEventAt).toEqual(before.subscriptionEventAt)
  })

  it('finishOnboarding marks only this café as set up', async () => {
    await finishOnboarding(A.cafeId)
    expect((await loadOnboarding(A.cafeId)).onboarded).toBe(true)
    expect((await cafeRow(A.cafeId)).status).toBe('draft') // set up ≠ published
  })
})

describe('setLogo', () => {
  it("stores the logo under this café's folder and points the café at it", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
    const url = await setLogo(A.cafeId, png)
    const key = url.replace('https://test.invalid/', '')
    expect(key).toMatch(new RegExp(`^cafes/${A.cafeId}/logo-[0-9a-f-]{36}\\.png$`))
    expect(testStoredObject(key)).toEqual(png)
    expect((await cafeRow(A.cafeId)).logoUrl).toBe(url)
  })

  it('refuses a file that is not really an image, and keeps the old logo', async () => {
    const before = (await cafeRow(A.cafeId)).logoUrl
    await expect(setLogo(A.cafeId, new TextEncoder().encode('<svg onload="alert(1)"/>'))).rejects.toThrow(
      UploadError,
    )
    expect((await cafeRow(A.cafeId)).logoUrl).toBe(before)
  })
})

describe('draft preview links', () => {
  it('a draft is hidden from the public', async () => {
    expect(await loadPublicCafe(A.slug)).toBeNull()
  })

  it('a valid preview token for THIS café shows it', async () => {
    const cafe = await loadPublicCafe(A.slug, undefined, createPreviewToken(A.cafeId))
    expect(cafe?.slug).toBe(A.slug)
  })

  it("another café's token does not", async () => {
    expect(await loadPublicCafe(A.slug, undefined, createPreviewToken(B.cafeId))).toBeNull()
  })
})
