/**
 * PLATFORM ADMIN actions (you, not a café): give someone access to a café.
 * Used by `npm run admin:add-user` and by the tests. Never exposed as a server function
 * or route: there is no way to call this from a browser.
 */
import { randomBytes } from 'node:crypto'
import { auth } from './auth.ts'
import { findCafeBySlug, linkCafeToOrganization } from './db/tenant.ts'
import { strongestRole, type StaffRole } from './roles.ts'

export type AddUserInput = {
  cafeSlug: string
  email: string
  role: StaffRole
  name?: string
  /** Leave empty to generate a strong temporary password. */
  password?: string
}

export type AddUserResult = {
  userId: string
  email: string
  /** Only set when a NEW account was created: show it once, never store it. */
  temporaryPassword: string | null
  role: StaffRole
  cafeSlug: string
  organizationId: string
}

export class AdminError extends Error {
  override name = 'AdminError'
}

/**
 * 1. Finds or creates the user (email + password).
 * 2. First person for a café must be the owner: that creates the café's organization
 *    and links it (cafes.organization_id).
 * 3. Otherwise adds them to the café's organization with the role.
 */
export async function addUserToCafe(input: AddUserInput): Promise<AddUserResult> {
  const email = input.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminError(`Invalid email: ${email}`)

  const cafe = await findCafeBySlug(input.cafeSlug)
  if (!cafe) throw new AdminError(`No café with slug "${input.cafeSlug}"`)

  const ctx = await auth.$context

  // 1. The account.
  let temporaryPassword: string | null = null
  let user = (await ctx.internalAdapter.findUserByEmail(email))?.user
  if (!user) {
    const password = input.password ?? randomBytes(12).toString('base64url')
    if (password.length < 10) throw new AdminError('Password must be at least 10 characters')
    user = await ctx.internalAdapter.createUser(
      {
        email,
        name: input.name ?? email.split('@')[0] ?? email,
        emailVerified: true,
      },
      { method: 'admin' },
    )
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: 'credential',
      accountId: user.id,
      password: await ctx.password.hash(password),
    })
    temporaryPassword = input.password ? null : password
  }

  // 2. The café's organization (created with its first owner).
  let organizationId = cafe.organizationId
  if (!organizationId) {
    if (input.role !== 'owner') {
      throw new AdminError(`${cafe.slug} has no owner yet: add an owner first`)
    }
    // Server-side call with `userId` and no session = a system action, allowed even
    // though users can't create organizations themselves.
    const org = await auth.api.createOrganization({
      body: { name: cafe.name, slug: cafe.slug, userId: user.id },
    })
    if (!org) throw new AdminError('Could not create the organization')
    organizationId = org.id
    await linkCafeToOrganization(cafe.id, organizationId)
    return { userId: user.id, email, temporaryPassword, role: 'owner', cafeSlug: cafe.slug, organizationId }
  }

  // 3. Add to an existing organization (or report the role they already have).
  const existing = await ctx.adapter.findOne<{ role: string }>({
    model: 'member',
    where: [
      { field: 'organizationId', value: organizationId },
      { field: 'userId', value: user.id },
    ],
  })
  if (existing) {
    const current = strongestRole(existing.role)
    if (current !== input.role) {
      throw new AdminError(
        `${email} is already "${existing.role}" at ${cafe.slug}. Changing roles isn't supported by this script yet.`,
      )
    }
    return { userId: user.id, email, temporaryPassword, role: input.role, cafeSlug: cafe.slug, organizationId }
  }

  await auth.api.addMember({ body: { userId: user.id, role: input.role, organizationId } })
  return { userId: user.id, email, temporaryPassword, role: input.role, cafeSlug: cafe.slug, organizationId }
}
