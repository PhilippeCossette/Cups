/** Café roles. Kept in its own file so scripts can use it without the web server. */

export type StaffRole = 'owner' | 'staff'

/**
 * Better Auth can store several roles as "owner,staff". We keep the strongest one we
 * know; unknown roles (e.g. Better Auth's default "member") give no access.
 */
export function strongestRole(stored: string): StaffRole | null {
  const roles = stored.split(',').map((r) => r.trim())
  if (roles.includes('owner')) return 'owner'
  if (roles.includes('staff')) return 'staff'
  return null
}
