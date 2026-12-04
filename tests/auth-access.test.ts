/**
 * 🔒 Who can reach which café. Runs against the test database with the real Better Auth
 * config (src/server/auth.ts): owners, staff, customers, and people who shouldn't get in.
 */
import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { addUserToCafe, AdminError } from '#/server/admin'
import { auth, lastDevCode } from '#/server/auth'
import { organization, user } from '#/server/db/auth-schema'
import { closeDb, db } from '#/server/db/index'
import { cafes, members } from '#/server/db/schema'
import { forCafe } from '#/server/db/tenant'
import { strongestRole } from '#/server/roles'
import {
  AccessError,
  joinCafe,
  resolveMemberAccess,
  resolveStaffAccess,
  setMemberName,
  type PhoneUser,
} from '#/server/session'
import { createCafeFixture, deleteCreatedCafes, one, randomPhone, type CafeFixture } from './helpers'

const BASE = 'http://localhost:3000/api/auth'
const PASSWORD = 'correct-horse-battery-staple'

let A: CafeFixture
let B: CafeFixture
let C: CafeFixture // a café nobody has been added to yet
let ownerA: Awaited<ReturnType<typeof addUserToCafe>>
let staffA: Awaited<ReturnType<typeof addUserToCafe>>
let ownerB: Awaited<ReturnType<typeof addUserToCafe>>
const extraOrgIds: string[] = []

const email = (label: string) => `${label}-${randomUUID()}@test.invalid`

async function expectAccessError(promise: Promise<unknown>, code: AccessError['code']) {
  await expect(promise).rejects.toSatisfy(
    (e: unknown) => e instanceof AccessError && e.code === code,
  )
}

/** Logs a customer in by SMS (the dev outbox gives us the code) and returns their user. */
async function phoneLogin(phone: string): Promise<PhoneUser> {
  await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone } })
  const code = lastDevCode(phone)
  expect(code).toMatch(/^\d{6}$/)
  const result = await auth.api.verifyPhoneNumber({ body: { phoneNumber: phone, code: code! } })
  return result.user as PhoneUser
}

/** Calls Better Auth over HTTP, like a browser would. */
async function http(path: string, body: unknown, cookie?: string) {
  return auth.handler(
    new Request(`${BASE}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  )
}

function sessionCookie(response: Response) {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
}

beforeAll(async () => {
  A = await createCafeFixture('auth-a')
  B = await createCafeFixture('auth-b')
  C = await createCafeFixture('auth-c')
  ownerA = await addUserToCafe({ cafeSlug: A.slug, email: email('owner-a'), role: 'owner', password: PASSWORD })
  staffA = await addUserToCafe({ cafeSlug: A.slug, email: email('staff-a'), role: 'staff' })
  ownerB = await addUserToCafe({ cafeSlug: B.slug, email: email('owner-b'), role: 'owner' })
})

afterAll(async () => {
  const orgIds = [ownerA?.organizationId, ownerB?.organizationId, ...extraOrgIds].filter(Boolean)
  await deleteCreatedCafes()
  // Users created by these tests: emails end in @test.invalid, or phone users (@phone.invalid)
  // we logged in. Sessions, accounts and org memberships cascade.
  const testUsers = await db.select({ id: user.id, email: user.email }).from(user)
  const ids = testUsers
    .filter((u) => u.email.endsWith('@test.invalid') || u.email.endsWith('@phone.invalid'))
    .map((u) => u.id)
  if (ids.length) await db.delete(user).where(inArray(user.id, ids))
  if (orgIds.length) await db.delete(organization).where(inArray(organization.id, orgIds as string[]))
  await closeDb()
})

describe('admin: adding people to a café', () => {
  it('links the café to its new organization when the owner is added', async () => {
    const [row] = await db.select().from(cafes).where(eq(cafes.id, A.cafeId))
    expect(row?.organizationId).toBe(ownerA.organizationId)
    expect(ownerB.organizationId).not.toBe(ownerA.organizationId)
  })

  it('gives new accounts a temporary password, shown once', () => {
    expect(staffA.temporaryPassword).toMatch(/^.{16}$/)
    expect(ownerA.temporaryPassword).toBeNull() // a password was given
  })

  it('refuses staff before the café has an owner', async () => {
    await expect(
      addUserToCafe({ cafeSlug: C.slug, email: email('early-staff'), role: 'staff' }),
    ).rejects.toBeInstanceOf(AdminError)
  })

  it('refuses an unknown café', async () => {
    await expect(
      addUserToCafe({ cafeSlug: 'no-such-cafe', email: email('x'), role: 'owner' }),
    ).rejects.toBeInstanceOf(AdminError)
  })
})

describe('staff access (dashboard / staff page)', () => {
  it('an owner gets their own café, as owner', async () => {
    const access = await resolveStaffAccess(ownerA.userId, null, ['owner'])
    expect(access).toMatchObject({ cafeId: A.cafeId, role: 'owner', userId: ownerA.userId })
  })

  it('staff get their café as staff, and are refused owner-only actions', async () => {
    const access = await resolveStaffAccess(staffA.userId, null, ['owner', 'staff'])
    expect(access).toMatchObject({ cafeId: A.cafeId, role: 'staff' })
    await expectAccessError(resolveStaffAccess(staffA.userId, null, ['owner']), 'FORBIDDEN')
  })

  it("an owner of A can't reach B, even by naming B's organization as active", async () => {
    await expectAccessError(
      resolveStaffAccess(ownerA.userId, ownerB.organizationId, ['owner', 'staff']),
      'FORBIDDEN',
    )
  })

  it('nobody logged in → UNAUTHENTICATED', async () => {
    await expectAccessError(resolveStaffAccess(null, null, ['owner', 'staff']), 'UNAUTHENTICATED')
  })

  it('a customer (no café role) gets no dashboard access', async () => {
    const customer = await phoneLogin(randomPhone())
    await expectAccessError(resolveStaffAccess(customer.id, null, ['owner', 'staff']), 'FORBIDDEN')
  })

  it('an organization that is not linked to any café gives no access', async () => {
    const loner = await addUserToCafe({ cafeSlug: C.slug, email: email('loner'), role: 'owner' })
    extraOrgIds.push(loner.organizationId)
    // Unlink C again: the organization exists, but no café points at it.
    await db.update(cafes).set({ organizationId: null }).where(eq(cafes.id, C.cafeId))
    await expectAccessError(resolveStaffAccess(loner.userId, null, ['owner']), 'FORBIDDEN')
  })

  it('someone working at two cafés must pick one, and only gets the one picked', async () => {
    const both = await addUserToCafe({ cafeSlug: B.slug, email: email('both'), role: 'staff' })
    await addUserToCafe({ cafeSlug: A.slug, email: both.email, role: 'staff' })

    await expectAccessError(resolveStaffAccess(both.userId, null, ['staff']), 'FORBIDDEN')
    expect((await resolveStaffAccess(both.userId, ownerB.organizationId, ['staff'])).cafeId).toBe(
      B.cafeId,
    )
    expect((await resolveStaffAccess(both.userId, ownerA.organizationId, ['staff'])).cafeId).toBe(
      A.cafeId,
    )
  })

  it('unknown roles give nothing', () => {
    expect(strongestRole('member')).toBeNull()
    expect(strongestRole('admin')).toBeNull()
    expect(strongestRole('staff,owner')).toBe('owner')
  })
})

describe('customer access (phone login)', () => {
  it("a customer sees their own row at café A, and nothing of A's at café B", async () => {
    const memberA = one(await forCafe(A.cafeId).select(members, { where: eq(members.id, A.memberId) }))
    const customer = await phoneLogin(memberA.phone)
    expect(customer.phoneNumberVerified).toBe(true)

    const atA = await resolveMemberAccess(A.slug, customer)
    expect(atA?.cafe.id).toBe(A.cafeId)
    expect(atA?.member?.id).toBe(A.memberId)

    const atB = await resolveMemberAccess(B.slug, customer)
    expect(atB?.cafe.id).toBe(B.cafeId)
    expect(atB?.member).toBeNull() // never A's member
  })

  it('joining a café creates the row in THAT café only, once', async () => {
    const customer = await phoneLogin(randomPhone())
    const first = await joinCafe(B.slug, customer)
    const second = await joinCafe(B.slug, customer)
    expect(first?.member?.id).toBeDefined()
    expect(second?.member?.id).toBe(first?.member?.id)
    expect(first?.member?.cafeId).toBe(B.cafeId)

    const inA = await forCafe(A.cafeId).select(members, {
      where: eq(members.phone, customer.phoneNumber!),
    })
    expect(inA).toEqual([])
  })

  it('onboarding: saving a name changes the row in THIS café only', async () => {
    const customer = await phoneLogin(randomPhone())
    await joinCafe(A.slug, customer)
    await joinCafe(B.slug, customer)

    const saved = await setMemberName(A.slug, customer, '  Marie   Claire ')
    expect(saved.cafe.id).toBe(A.cafeId)
    expect(saved.member.name).toBe('Marie Claire')

    const inA = one(await forCafe(A.cafeId).select(members, { where: eq(members.phone, customer.phoneNumber!) }))
    const inB = one(await forCafe(B.cafeId).select(members, { where: eq(members.phone, customer.phoneNumber!) }))
    expect(inA.name).toBe('Marie Claire')
    expect(inB.name).toBeNull() // café B never gets it without the customer confirming there
  })

  it('onboarding: saving a name at a café not joined yet joins it', async () => {
    const customer = await phoneLogin(randomPhone())
    const saved = await setMemberName(B.slug, customer, 'Léa')
    expect(saved.member.cafeId).toBe(B.cafeId)
    expect(saved.member.name).toBe('Léa')
  })

  it('onboarding: refuses invalid names and logged-out people', async () => {
    const customer = await phoneLogin(randomPhone())
    await expect(setMemberName(A.slug, customer, '   ')).rejects.toThrow()
    await expect(setMemberName(A.slug, customer, 'x'.repeat(41))).rejects.toThrow()
    await expect(setMemberName(A.slug, customer, 'Ma\u0000rie')).rejects.toThrow()
    await expectAccessError(setMemberName(A.slug, null, 'Marie'), 'UNAUTHENTICATED')
    await expectAccessError(setMemberName('no-such-cafe', customer, 'Marie'), 'UNAUTHENTICATED')
  })

  it('the account name is only offered as a suggestion, cleaned', async () => {
    const customer = await phoneLogin(randomPhone())
    expect((await resolveMemberAccess(A.slug, { ...customer, name: '' }))?.accountName).toBeNull()
    expect((await resolveMemberAccess(A.slug, { ...customer, name: ' Éloïse ' }))?.accountName).toBe('Éloïse')
  })

  it('no verified phone → no customer access', async () => {
    expect(await resolveMemberAccess(A.slug, null)).toBeNull()
    expect(
      await resolveMemberAccess(A.slug, { id: 'x', phoneNumber: '+18195550101', phoneNumberVerified: false }),
    ).toBeNull()
    expect(await resolveMemberAccess(A.slug, { id: 'x', phoneNumber: null, phoneNumberVerified: true })).toBeNull()
  })

  it('an unknown café gives nothing', async () => {
    const customer = await phoneLogin(randomPhone())
    expect(await resolveMemberAccess('no-such-cafe', customer)).toBeNull()
  })

  it('rejects a wrong code', async () => {
    const phone = randomPhone()
    await auth.api.sendPhoneNumberOTP({ body: { phoneNumber: phone } })
    const wrong = lastDevCode(phone) === '000000' ? '111111' : '000000'
    await expect(
      auth.api.verifyPhoneNumber({ body: { phoneNumber: phone, code: wrong } }),
    ).rejects.toThrow()
  })

  it('refuses numbers outside North America', async () => {
    await expect(
      auth.api.sendPhoneNumberOTP({ body: { phoneNumber: '+33612345678' } }),
    ).rejects.toThrow()
    await expect(auth.api.sendPhoneNumberOTP({ body: { phoneNumber: '8195550101' } })).rejects.toThrow()
  })
})

describe('over HTTP, like a browser', () => {
  it('nobody can sign up with email from the website', async () => {
    const res = await http('/sign-up/email', { email: email('intruder'), password: PASSWORD, name: 'x' })
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('the phone + password sign-in route is switched off', async () => {
    const res = await http('/sign-in/phone-number', { phoneNumber: '+18195550101', password: PASSWORD })
    expect(res.status).toBe(404)
  })

  it('an owner can log in, but cannot create a new organization', async () => {
    const login = await http('/sign-in/email', { email: ownerA.email, password: PASSWORD })
    expect(login.status).toBe(200)
    const cookie = sessionCookie(login)
    expect(cookie).toContain('session_token')

    const create = await http('/organization/create', { name: 'Pirate', slug: `pirate-${randomUUID()}` }, cookie)
    expect(create.status).toBe(403)
  })

  it('a wrong password is refused', async () => {
    const res = await http('/sign-in/email', { email: ownerA.email, password: 'wrong-password-123' })
    expect(res.status).toBe(401)
  })
})
