import { randomUUID } from 'node:crypto'
import { inArray, like, or } from 'drizzle-orm'
import { user } from '#/server/db/auth-schema'
// Tests may use the raw client to set up cafés (creating a café is a platform
// action, not a café-scoped one). App code in src/ never does this.
import { db } from '#/server/db/index'
import { cafes, memberProgress, members, rewardPrograms, stampEvents } from '#/server/db/schema'
import { forCafe } from '#/server/db/tenant'

/** First row of a result, or a clear failure (keeps `noUncheckedIndexedAccess` happy). */
export function one<T>(rows: T[]): T {
  const row = rows[0]
  if (row === undefined) throw new Error('Expected at least one row, got none')
  return row
}

/**
 * Test accounts use example.com, a domain reserved for examples: it never receives
 * real mail. (Not `.invalid`: the app refuses those addresses, see isReservedEmail.)
 */
export const TEST_EMAIL_DOMAIN = 'cups-test.example.com'
export const testEmail = (label: string) => `${label}-${randomUUID()}@${TEST_EMAIL_DOMAIN}`

/**
 * Deletes every account the tests created: test emails, and phone-login customers
 * (`@phone.invalid`). Sessions, passwords and org memberships cascade.
 * Runs against the TEST database only (see global-setup).
 */
export async function deleteTestUsers() {
  await db
    .delete(user)
    .where(or(like(user.email, `%@${TEST_EMAIL_DOMAIN}`), like(user.email, '%@phone.invalid')))
}

export function randomPhone() {
  return `+1819${Math.floor(1_000_000 + Math.random() * 8_999_999)}`
}

export type CafeFixture = {
  cafeId: string
  slug: string
  memberId: string
  programId: string
  progressId: string
  eventId: string
}

const createdCafeIds: string[] = []

/** Creates a café with one row in every tenant table. */
export async function createCafeFixture(label: string): Promise<CafeFixture> {
  const cafe = one(
    await db
      .insert(cafes)
      .values({
        slug: `test-${label}-${randomUUID()}`,
        name: `Test café ${label}`,
        status: 'active',
        theme: {
          primary: '#6b3e26',
          primaryForeground: '#ffffff',
          background: '#fdf8f3',
          foreground: '#2b1d14',
          card: '#ffffff',
          radius: '1rem',
          fontHeading: 'Fraunces',
          fontBody: 'Inter',
        },
        copy: { clubName: 'Le Club', pointsWord: 'grains', welcome: 'Bienvenue!' },
      })
      .returning(),
  )
  createdCafeIds.push(cafe.id)

  const cafeDb = forCafe(cafe.id)
  const member = one(await cafeDb.insert(members, { phone: randomPhone(), name: `Member ${label}` }))
  const program = one(
    await cafeDb.insert(rewardPrograms, { name: 'Cafés', needed: 9, reward: '1 café gratuit' }),
  )
  const progress = one(
    await cafeDb.insert(memberProgress, { memberId: member.id, programId: program.id, count: 3 }),
  )
  const event = one(
    await cafeDb.insert(stampEvents, {
      memberId: member.id,
      programId: program.id,
      type: 'earn',
      amount: 1,
      source: 'staff',
    }),
  )

  return {
    cafeId: cafe.id,
    slug: cafe.slug,
    memberId: member.id,
    programId: program.id,
    progressId: progress.id,
    eventId: event.id,
  }
}

/** Deletes every café created by these helpers (rows in tenant tables cascade). */
export async function deleteCreatedCafes() {
  if (createdCafeIds.length === 0) return
  await db.delete(cafes).where(inArray(cafes.id, createdCafeIds))
  createdCafeIds.length = 0
}

/**
 * Asserts that a query failed with a given Postgres error code.
 * 23503 = foreign key violation, 23505 = unique violation.
 * Drizzle wraps driver errors, so the code can be on the error or on its `cause`.
 */
export async function expectPgError(promise: Promise<unknown>, code: string) {
  try {
    await promise
  } catch (error) {
    const err = error as { code?: string; cause?: { code?: string } }
    const actual = err.code ?? err.cause?.code
    if (actual !== code) {
      throw new Error(`Expected Postgres error ${code}, got ${actual ?? 'none'}: ${String(error)}`)
    }
    return
  }
  throw new Error(`Expected Postgres error ${code}, but the query succeeded`)
}
