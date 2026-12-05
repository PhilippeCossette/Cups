/**
 * Owner self-signup (step A): email verification, password reset, creating a DRAFT
 * café, and who can see a draft. Runs against the test database with the real
 * Better Auth config. Emails are never sent in tests: they land in the dev outbox.
 */
import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cafePath, newCafeSlugSchema, slugify } from '#/lib/slug'
import { addUserToCafe } from '#/server/admin'
import { auth, isReservedEmail, lastDevCode } from '#/server/auth'
import { loadPublicCafe } from '#/server/cafe'
import { checkCafeSlug, createCafeForOwner, type SignupUser } from '#/server/cafe-signup'
import { organization, user } from '#/server/db/auth-schema'
import { closeDb, db } from '#/server/db/index'
import { cafes } from '#/server/db/schema'
import { lastDevEmail } from '#/server/email'
import { AccessError, joinCafe, resolveStaffAccess, type PhoneUser } from '#/server/session'
import {
  createCafeFixture,
  deleteCreatedCafes,
  deleteTestUsers,
  randomPhone,
  testEmail,
  type CafeFixture,
} from './helpers'

const BASE = 'http://localhost:3000/api/auth'
const PASSWORD = 'correct-horse-battery-staple'

let A: CafeFixture // an active café with its own owner
let ownerOfA: Awaited<ReturnType<typeof addUserToCafe>>
const createdSlugs: string[] = []

async function http(path: string, body: unknown) {
  return auth.handler(
    new Request(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify(body),
    }),
  )
}

/** The token inside the last link emailed to this address. */
function tokenFromLastEmail(address: string): string {
  const email = lastDevEmail(address)
  expect(email).toBeDefined()
  const url = email!.text.match(/https?:\/\/\S+/)?.[0]
  expect(url).toBeDefined()
  const parsed = new URL(url!)
  // Verification links: ?token=...  Reset links: /reset-password/<token>
  return parsed.searchParams.get('token') ?? parsed.pathname.split('/').pop()!
}

/** Signs up over HTTP, like the /inscription page does. */
async function signUp(address: string) {
  const res = await http('/sign-up/email', { email: address, password: PASSWORD, name: 'Marie Test' })
  expect(res.status).toBe(200)
}

/** Signs up AND clicks the emailed link. Returns the verified user. */
async function verifiedOwner(label: string): Promise<SignupUser> {
  const address = testEmail(label)
  await signUp(address)
  await auth.api.verifyEmail({ query: { token: tokenFromLastEmail(address) } })
  const [row] = await db.select().from(user).where(eq(user.email, address))
  expect(row?.emailVerified).toBe(true)
  return row!
}

/** A fresh, unused, valid café link. */
const freshSlug = (label: string) => {
  const slug = `cafe-${label}-${randomUUID().slice(0, 8)}`
  createdSlugs.push(slug)
  return slug
}

async function expectAccessError(promise: Promise<unknown>, code: AccessError['code']) {
  await expect(promise).rejects.toSatisfy((e: unknown) => e instanceof AccessError && e.code === code)
}

beforeAll(async () => {
  A = await createCafeFixture('signup-a')
  ownerOfA = await addUserToCafe({ cafeSlug: A.slug, email: testEmail('owner-a'), role: 'owner' })
})

afterAll(async () => {
  await deleteCreatedCafes()
  const drafts = await db
    .select({ orgId: cafes.organizationId })
    .from(cafes)
    .where(inArray(cafes.slug, createdSlugs.length ? createdSlugs : ['-']))
  if (createdSlugs.length) await db.delete(cafes).where(inArray(cafes.slug, createdSlugs))
  const orgIds = [ownerOfA.organizationId, ...drafts.map((d) => d.orgId)].filter(
    (id): id is string => Boolean(id),
  )
  if (orgIds.length) await db.delete(organization).where(inArray(organization.id, orgIds))
  await deleteTestUsers()
  await closeDb()
})

describe('café links (pure)', () => {
  it('slugify turns a name into a link', () => {
    expect(slugify('Sacré Cœur Café!')).toBe('sacre-coeur-cafe')
    expect(slugify('  Le   Bistro  ')).toBe('le-bistro')
    expect(slugify('Ça & Là')).toBe('ca-la')
    expect(slugify('!!!')).toBe('')
  })

  it('refuses bad formats and reserved words', () => {
    for (const bad of ['a', 'Mon Cafe', 'cafe--x', '-cafe', 'café', 'admin', 'dashboard', 'www']) {
      expect(newCafeSlugSchema.safeParse(bad).success, bad).toBe(false)
    }
    expect(newCafeSlugSchema.safeParse('cafe-du-coin').success).toBe(true)
  })

  it('refuses the names of our own pages, since cafés live at the root (ADR-0001)', () => {
    const ourPages = [
      'connexion', 'inscription', 'creer', 'mot-de-passe-oublie', 'reinitialiser', 'staff', 'api',
      'tarifs', 'prix', 'a-propos', 'contact', 'faq', 'conditions', 'confidentialite', 'legal',
      'fr', 'en', 'c',
    ]
    for (const page of ourPages) {
      expect(newCafeSlugSchema.safeParse(page).success, page).toBe(false)
    }
  })

  it('cafePath builds the root link, with an optional encoded preview token', () => {
    expect(cafePath('sacre-coeur')).toBe('/sacre-coeur')
    expect(cafePath('sacre-coeur', 'a+b/c=')).toBe('/sacre-coeur?preview=a%2Bb%2Fc%3D')
  })

  it('isReservedEmail spots .invalid addresses only', () => {
    expect(isReservedEmail('18195550101@phone.invalid')).toBe(true)
    expect(isReservedEmail('X@Phone.INVALID ')).toBe(true)
    expect(isReservedEmail('marie@cafe.ca')).toBe(false)
    expect(isReservedEmail(undefined)).toBe(false)
  })
})

describe('signup + email verification', () => {
  it('a new account cannot log in until its email is confirmed', async () => {
    const address = testEmail('unverified')
    await signUp(address)
    expect(lastDevEmail(address)?.subject).toContain('Confirme ton courriel')

    const login = await http('/sign-in/email', { email: address, password: PASSWORD })
    expect(login.status).toBe(403)

    await auth.api.verifyEmail({ query: { token: tokenFromLastEmail(address) } })
    const after = await http('/sign-in/email', { email: address, password: PASSWORD })
    expect(after.status).toBe(200)
  })

  it('signing up again with a taken email looks like a normal signup (no leak)', async () => {
    const res = await http('/sign-up/email', { email: ownerOfA.email, password: PASSWORD, name: 'Copie' })
    expect(res.status).toBe(200)
  })

  it("refuses .invalid addresses, so nobody can squat a customer's phone account", async () => {
    const squat = `${randomPhone().replace(/\D/g, '')}@phone.invalid`
    const res = await http('/sign-up/email', { email: squat, password: PASSWORD, name: 'x' })
    expect(res.status).toBe(400)
    const [row] = await db.select().from(user).where(eq(user.email, squat))
    expect(row).toBeUndefined()
  })

  it('escapes the name in the email HTML', async () => {
    const address = testEmail('xss')
    await http('/sign-up/email', { email: address, password: PASSWORD, name: '<script>x</script>' })
    expect(lastDevEmail(address)?.html).not.toContain('<script>')
  })
})

describe('password reset', () => {
  it('the emailed link sets a new password', async () => {
    const owner = await verifiedOwner('reset')
    const res = await http('/request-password-reset', { email: owner.email, redirectTo: '/reinitialiser' })
    expect(res.status).toBe(200)
    expect(lastDevEmail(owner.email)?.subject).toContain('mot de passe')

    const newPassword = 'another-long-password-42'
    await auth.api.resetPassword({ body: { newPassword, token: tokenFromLastEmail(owner.email) } })

    expect((await http('/sign-in/email', { email: owner.email, password: PASSWORD })).status).toBe(401)
    expect((await http('/sign-in/email', { email: owner.email, password: newPassword })).status).toBe(200)
  })

  it('answers the same for an unknown email (no leak)', async () => {
    const res = await http('/request-password-reset', { email: testEmail('nobody'), redirectTo: '/reinitialiser' })
    expect(res.status).toBe(200)
  })
})

describe('creating a café', () => {
  it('creates a DRAFT café, with the user as its owner', async () => {
    const owner = await verifiedOwner('creator')
    const slug = freshSlug('creator')
    const result = await createCafeForOwner(owner, { name: '  Café   du Coin ', slug })
    expect(result).toMatchObject({ ok: true, slug })

    const [cafe] = await db.select().from(cafes).where(eq(cafes.slug, slug))
    expect(cafe?.status).toBe('draft')
    expect(cafe?.name).toBe('Café du Coin')

    const access = await resolveStaffAccess(owner.id, null, ['owner'])
    expect(access).toMatchObject({ cafeSlug: slug, role: 'owner', cafeStatus: 'draft' })
  })

  it('one café per account', async () => {
    const owner = await verifiedOwner('twice')
    expect((await createCafeForOwner(owner, { name: 'Premier', slug: freshSlug('one') })).ok).toBe(true)
    expect(await createCafeForOwner(owner, { name: 'Deuxième', slug: freshSlug('two') })).toEqual({
      ok: false,
      reason: 'ALREADY_OWNER',
    })
  })

  it('refuses a link that is already taken, and leaves nothing behind', async () => {
    const owner = await verifiedOwner('taken')
    expect(await createCafeForOwner(owner, { name: 'Copieur', slug: A.slug })).toEqual({
      ok: false,
      reason: 'SLUG_TAKEN',
    })
    // No organization was created for them.
    await expectAccessError(resolveStaffAccess(owner.id, null, ['owner']), 'FORBIDDEN')
  })

  it('refuses invalid input', async () => {
    const owner = await verifiedOwner('invalid')
    await expect(createCafeForOwner(owner, { name: 'X', slug: freshSlug('short-name') })).rejects.toThrow()
    await expect(createCafeForOwner(owner, { name: 'Bon nom', slug: 'admin' })).rejects.toThrow()
    await expect(createCafeForOwner(owner, { name: 'Bon nom', slug: 'Pas Bon' })).rejects.toThrow()
  })

  it('refuses logged-out people, unverified emails and phone-only customers', async () => {
    await expectAccessError(createCafeForOwner(null, { name: 'Café', slug: freshSlug('anon') }), 'UNAUTHENTICATED')

    const address = testEmail('not-verified')
    await signUp(address)
    const [unverified] = await db.select().from(user).where(eq(user.email, address))
    await expectAccessError(
      createCafeForOwner(unverified!, { name: 'Café', slug: freshSlug('unverified') }),
      'FORBIDDEN',
    )

    const customer = { id: 'x', email: '18195550101@phone.invalid', emailVerified: true }
    await expectAccessError(
      createCafeForOwner(customer, { name: 'Café', slug: freshSlug('customer') }),
      'FORBIDDEN',
    )
  })

  it('checks link availability', async () => {
    expect(await checkCafeSlug(A.slug)).toMatchObject({ available: false })
    expect(await checkCafeSlug('admin')).toMatchObject({ available: false })
    expect(await checkCafeSlug('Pas Bon')).toMatchObject({ available: false })
    expect(await checkCafeSlug(`libre-${randomUUID().slice(0, 8)}`)).toMatchObject({ available: true })
  })
})

describe('🔒 who can see a draft', () => {
  let draftSlug: string
  let draftOwner: SignupUser

  beforeAll(async () => {
    draftOwner = await verifiedOwner('draft-owner')
    draftSlug = freshSlug('draft')
    expect((await createCafeForOwner(draftOwner, { name: 'Café Brouillon', slug: draftSlug })).ok).toBe(true)
  })

  it('the public gets "not found"', async () => {
    expect(await loadPublicCafe(draftSlug)).toBeNull()
    expect(await loadPublicCafe(draftSlug, null)).toBeNull()
  })

  it('its own owner can preview it', async () => {
    const cafe = await loadPublicCafe(draftSlug, draftOwner.id)
    expect(cafe?.status).toBe('draft')
    expect(cafe?.name).toBe('Café Brouillon')
  })

  it("another café's owner cannot", async () => {
    expect(await loadPublicCafe(draftSlug, ownerOfA.userId)).toBeNull()
  })

  it('an active café is visible to everyone', async () => {
    expect((await loadPublicCafe(A.slug))?.status).toBe('active')
  })

  it('customers cannot join a draft', async () => {
    const phone = randomPhone()
    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone } })
    const result = await auth.api.verifyPhoneNumber({
      body: { phoneNumber: phone, code: lastDevCode(phone)! },
    })
    const customer = result.user as PhoneUser
    expect(await joinCafe(draftSlug, customer)).toBeNull()
    expect(await joinCafe(A.slug, customer)).not.toBeNull()
  })
})

describe('🔒 who can see a suspended café (#6)', () => {
  let staffOfA: Awaited<ReturnType<typeof addUserToCafe>>
  let otherOwner: SignupUser

  beforeAll(async () => {
    staffOfA = await addUserToCafe({ cafeSlug: A.slug, email: testEmail('staff-a'), role: 'staff' })
    otherOwner = await verifiedOwner('other-owner')
    expect((await createCafeForOwner(otherOwner, { name: 'Autre café', slug: freshSlug('other') })).ok).toBe(true)
    // Its Subscription ended (the webhook would do this): published, then hidden again.
    await db.update(cafes).set({ status: 'suspended' }).where(eq(cafes.id, A.cafeId))
  })

  afterAll(async () => {
    await db.update(cafes).set({ status: 'active' }).where(eq(cafes.id, A.cafeId))
  })

  it('looks exactly like a missing café to the public', async () => {
    expect(await loadPublicCafe(A.slug)).toBeNull()
    expect(await loadPublicCafe(A.slug, null)).toBeNull()
    expect(await loadPublicCafe(A.slug)).toEqual(await loadPublicCafe('no-such-cafe'))
  })

  it('its owner and its staff can still preview it', async () => {
    expect((await loadPublicCafe(A.slug, ownerOfA.userId))?.status).toBe('suspended')
    expect((await loadPublicCafe(A.slug, staffOfA.userId))?.status).toBe('suspended')
  })

  it("another café's owner cannot", async () => {
    expect(await loadPublicCafe(A.slug, otherOwner.id)).toBeNull()
  })

  it('customers cannot join it', async () => {
    const phone = randomPhone()
    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone } })
    const result = await auth.api.verifyPhoneNumber({
      body: { phoneNumber: phone, code: lastDevCode(phone)! },
    })
    expect(await joinCafe(A.slug, result.user as PhoneUser)).toBeNull()
  })
})
