/**
 * Self-serve café creation (owner signup, step A).
 *
 * A verified owner creates ONE café. It starts as a hidden DRAFT with a default brand;
 * onboarding (step B) fills it in and paying (step C) publishes it.
 *
 * Kept separate from the server functions (owner.functions.ts) and taking plain values,
 * so the tests can check the rules without a browser.
 */
import { z } from 'zod'
import { DEFAULT_COPY, DEFAULT_LAYOUT, DEFAULT_THEME } from '../lib/cafe-config.ts'
import { cafeNameSchema, newCafeSlugSchema } from '../lib/slug.ts'
import { auth, isReservedEmail } from './auth.ts'
import { createDraftCafe, isCafeSlugTaken, listStaffCafes } from './db/tenant.ts'
import { strongestRole } from './roles.ts'
import { AccessError } from './session.ts'

export const createCafeInput = z.object({
  name: cafeNameSchema,
  slug: newCafeSlugSchema,
})

/** The parts of a Better Auth user we rely on here. */
export type SignupUser = {
  id: string
  email: string
  emailVerified: boolean
}

/** Expected refusals, shown to the owner as a message (not bugs). */
export type CreateCafeRefusal = 'SLUG_TAKEN' | 'ALREADY_OWNER'

export type CreateCafeResult =
  | { ok: true; cafeId: string; slug: string; organizationId: string }
  | { ok: false; reason: CreateCafeRefusal }

/** Only a real, verified email account may create a café (never a phone-only customer). */
function requireVerifiedOwner(user: SignupUser | null | undefined): SignupUser {
  if (!user) throw new AccessError('UNAUTHENTICATED', 'Not logged in')
  if (!user.emailVerified || isReservedEmail(user.email)) {
    throw new AccessError('FORBIDDEN', 'A verified email is required to create a café')
  }
  return user
}

/** Is this user already the owner of a café? (One café per account, for now.) */
export async function ownsACafe(userId: string): Promise<boolean> {
  const cafes = await listStaffCafes(userId)
  return cafes.some((c) => strongestRole(c.role) === 'owner')
}

/** For the live "disponible ✓ / déjà pris" check while typing the link. */
export async function checkCafeSlug(
  rawSlug: string,
): Promise<{ available: true; slug: string } | { available: false; message: string }> {
  const parsed = newCafeSlugSchema.safeParse(rawSlug)
  if (!parsed.success) {
    return { available: false, message: parsed.error.issues[0]?.message ?? 'Lien invalide.' }
  }
  if (await isCafeSlugTaken(parsed.data)) {
    return { available: false, message: 'Ce lien est déjà pris.' }
  }
  return { available: true, slug: parsed.data }
}

function isUniqueViolation(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } }
  return (e.code ?? e.cause?.code) === '23505'
}

/**
 * Creates the owner's café:
 *   1. checks the owner (verified email, no café yet) and the input
 *   2. creates the Better Auth organization, with this user as `owner`
 *   3. creates the café as a draft, linked to that organization
 * If step 3 fails, step 2 is undone, so nothing is left half-made.
 */
export async function createCafeForOwner(
  user: SignupUser | null | undefined,
  rawInput: unknown,
): Promise<CreateCafeResult> {
  const owner = requireVerifiedOwner(user)
  const { name, slug } = createCafeInput.parse(rawInput)

  if (await ownsACafe(owner.id)) return { ok: false, reason: 'ALREADY_OWNER' }
  if (await isCafeSlugTaken(slug)) return { ok: false, reason: 'SLUG_TAKEN' }

  // 2. Server-side call with `userId` and no session = a system action, allowed even
  //    though users can't create organizations through Better Auth's own route.
  let organizationId: string
  try {
    const org = await auth.api.createOrganization({ body: { name, slug, userId: owner.id } })
    if (!org) throw new Error('Better Auth returned no organization')
    organizationId = org.id
  } catch (error) {
    // Someone took the same link between our check and now.
    if (await isCafeSlugTaken(slug)) return { ok: false, reason: 'SLUG_TAKEN' }
    throw error
  }

  // 3. The café itself.
  try {
    const cafe = await createDraftCafe({
      slug,
      name,
      organizationId,
      theme: DEFAULT_THEME,
      copy: DEFAULT_COPY,
      layout: DEFAULT_LAYOUT,
      features: {},
    })
    return { ok: true, cafeId: cafe.id, slug: cafe.slug, organizationId }
  } catch (error) {
    // Undo step 2 (its owner membership is deleted with it, by cascade).
    const ctx = await auth.$context
    await ctx.adapter.delete({ model: 'organization', where: [{ field: 'id', value: organizationId }] })
    if (isUniqueViolation(error)) return { ok: false, reason: 'SLUG_TAKEN' }
    throw error
  }
}
