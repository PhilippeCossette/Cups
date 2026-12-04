/**
 * 🔒 WHO is asking, and WHICH café they may touch. Every server function that reads or
 * writes café data starts with one of these:
 *
 *   const { cafeId, role } = await requireStaff(['owner'])      // dashboard / staff page
 *   const me = await getMemberAccess(slug)                      // customer app
 *
 * The café id they return is resolved here, on the server, from the session cookie
 * (and the URL slug for customers). The client never gets to choose it.
 *
 * The `resolve…` functions hold the actual rules and take plain values, so the tests
 * can check them without a browser. The `require…` / `get…` wrappers only read the
 * session from the current request and call them.
 */
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { cleanMemberName, memberNameSchema } from '../lib/member-name.ts'
import { auth } from './auth.ts'
import { members, type CafeStatus } from './db/schema.ts'
import { findCafeBySlug, forCafe, listStaffCafes, type Cafe } from './db/tenant.ts'
import { strongestRole, type StaffRole } from './roles.ts'

export type { StaffRole }

export class AccessError extends Error {
  override name = 'AccessError'
  constructor(
    /** UNAUTHENTICATED → send to login. FORBIDDEN → logged in, but not allowed. */
    readonly code: 'UNAUTHENTICATED' | 'FORBIDDEN',
    message: string,
  ) {
    super(message)
  }
}

/* ───────────── Owners & staff ───────────── */

export type StaffAccess = {
  cafeId: string
  cafeName: string
  cafeSlug: string
  cafeStatus: CafeStatus
  /** Has the owner finished the setup wizard? */
  cafeOnboarded: boolean
  userId: string
  role: StaffRole
}

/**
 * The café a logged-in user is working on, if they're allowed.
 * - `activeOrganizationId` (from the session) picks the café when the user has several.
 *   It must be one of the user's own cafés, otherwise: refused (no silent fallback).
 * - With no active organization and exactly one café, that café is used.
 */
export async function resolveStaffAccess(
  userId: string | null | undefined,
  activeOrganizationId: string | null | undefined,
  allowed: readonly StaffRole[],
): Promise<StaffAccess> {
  if (!userId) throw new AccessError('UNAUTHENTICATED', 'Not logged in')

  const cafes = await listStaffCafes(userId)
  let chosen
  if (activeOrganizationId) {
    chosen = cafes.find((c) => c.organizationId === activeOrganizationId)
  } else if (cafes.length === 1) {
    chosen = cafes[0]
  } else if (cafes.length > 1) {
    throw new AccessError('FORBIDDEN', 'Several cafés: choose one first')
  }
  if (!chosen) throw new AccessError('FORBIDDEN', 'This account has no access to a café')

  const role = strongestRole(chosen.role)
  if (!role || !allowed.includes(role)) {
    throw new AccessError('FORBIDDEN', `Role "${chosen.role}" cannot do this`)
  }

  return {
    cafeId: chosen.cafeId,
    cafeName: chosen.cafeName,
    cafeSlug: chosen.cafeSlug,
    cafeStatus: chosen.cafeStatus,
    cafeOnboarded: chosen.cafeOnboardedAt !== null,
    userId,
    role,
  }
}

export async function currentSession() {
  return auth.api.getSession({ headers: getRequestHeaders() as unknown as Headers })
}

/** The logged-in user's id, or null. */
export async function currentUserId(): Promise<string | null> {
  return (await currentSession())?.user.id ?? null
}

/** For dashboard/staff server functions. Throws AccessError when not allowed. */
export async function requireStaff(allowed: readonly StaffRole[] = ['owner', 'staff']) {
  const session = await currentSession()
  return resolveStaffAccess(session?.user.id, session?.session.activeOrganizationId, allowed)
}

/* ───────────── Customers ───────────── */

export type MemberAccess = {
  cafe: Cafe
  /** This person's row in THIS café, or null if they never joined it. */
  member: typeof members.$inferSelect | null
  phone: string
  /**
   * The first name saved on the person's ACCOUNT (from any café), or null.
   * Only used to pre-fill the onboarding field: it is never copied into a café's
   * member row without the customer confirming it there.
   */
  accountName: string | null
}

/** The parts of a Better Auth user we rely on for customers. */
export type PhoneUser = {
  id: string
  name?: string | null
  phoneNumber?: string | null
  phoneNumberVerified?: boolean | null
}

/** A customer is identified by a phone number Better Auth has VERIFIED by SMS. */
function verifiedPhone(user: PhoneUser | null | undefined): string | null {
  if (!user?.phoneNumber || user.phoneNumberVerified !== true) return null
  return user.phoneNumber
}

/**
 * The customer's view of one café: the café from the URL slug, and their member row
 * in THAT café (looked up by their verified phone). Being a member of café A gives
 * nothing at café B. Returns null when the café doesn't exist, isn't published
 * (draft/suspended cafés have no customers), or nobody is logged in.
 */
export async function resolveMemberAccess(
  slug: string,
  user: PhoneUser | null | undefined,
): Promise<MemberAccess | null> {
  const phone = verifiedPhone(user)
  if (!phone) return null
  const cafe = await findCafeBySlug(slug)
  if (!cafe || cafe.status !== 'active') return null

  const [member] = await forCafe(cafe.id).select(members, {
    where: eq(members.phone, phone),
    limit: 1,
  })
  return { cafe, member: member ?? null, phone, accountName: cleanMemberName(user?.name) }
}

/**
 * Creates the customer's member row in this café if it doesn't exist yet (first login
 * at this café). Safe to call twice, even at the same time.
 */
export async function joinCafe(
  slug: string,
  user: PhoneUser | null | undefined,
): Promise<MemberAccess | null> {
  const access = await resolveMemberAccess(slug, user)
  if (!access || access.member) return access

  try {
    const [created] = await forCafe(access.cafe.id).insert(members, { phone: access.phone })
    return { ...access, member: created ?? null }
  } catch (error) {
    // Two tabs logging in at once: the other one created the row first. Read it back.
    const code = (error as { code?: string; cause?: { code?: string } })
    if ((code.code ?? code.cause?.code) === '23505') return resolveMemberAccess(slug, user)
    throw error
  }
}

/**
 * Saves the customer's first name on their member row in THIS café (onboarding).
 * Joins the café first if needed. The name is checked again here, even though the
 * server function already validated it: this function must be safe on its own.
 */
export async function setMemberName(
  slug: string,
  user: PhoneUser | null | undefined,
  rawName: string,
): Promise<MemberAccess & { member: typeof members.$inferSelect }> {
  const name = memberNameSchema.parse(rawName)
  const access = await joinCafe(slug, user)
  if (!access?.member) throw new AccessError('UNAUTHENTICATED', 'Not logged in')

  // 🔒 cafe.id comes from the slug (server side), member.id from the verified phone.
  const [updated] = await forCafe(access.cafe.id).update(
    members,
    { name },
    eq(members.id, access.member.id),
  )
  return { ...access, member: updated ?? { ...access.member, name } }
}

/** For the onboarding step: saves the name at this café, and on the person's account. */
export async function saveCurrentMemberName(slug: string, name: string) {
  const headers = getRequestHeaders() as unknown as Headers
  const session = await auth.api.getSession({ headers })
  const access = await setMemberName(slug, session?.user, name)
  // Kept on the account only to PRE-FILL the field at the next café they join.
  await auth.api.updateUser({ body: { name: access.member.name ?? name }, headers })
  return access
}

/** For customer server functions: the logged-in customer at this café, or null. */
export async function getMemberAccess(slug: string) {
  const session = await currentSession()
  return resolveMemberAccess(slug, session?.user)
}

/** For the "just logged in" step: same as getMemberAccess, creating the row if needed. */
export async function joinCurrentCafe(slug: string) {
  const session = await currentSession()
  return joinCafe(slug, session?.user)
}
