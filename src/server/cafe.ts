/**
 * Resolve the current café on the SERVER.
 *
 * Customer app: the café comes from the URL slug (later also custom domains).
 * Dashboard/staff: it comes from the logged-in user's organization (see session.ts).
 */
import { asc, eq } from 'drizzle-orm'
import {
  parseCopy,
  parseFeatures,
  parseLayout,
  parseTheme,
} from '#/lib/cafe-config'
import type { CafeCopy, CafeFeatures, CafeStatus, CafeTheme, Section } from '#/server/db/schema'
import { rewardPrograms } from '#/server/db/schema'
import { findCafeBySlug, forCafe, listStaffCafes, type Cafe } from '#/server/db/tenant'

export type PublicProgram = {
  id: string
  name: string
  needed: number
  reward: string
}

/**
 * What the customer app is allowed to see about a café. Built field by field (never by
 * spreading the DB row) so new internal columns can't leak to browsers by accident.
 */
export type PublicCafe = {
  slug: string
  name: string
  /** `active` for everyone; `draft`/`suspended` only ever reach the café's own staff (preview). */
  status: CafeStatus
  logoUrl: string | null
  stampUrl: string | null
  theme: CafeTheme
  layout: Section[]
  copy: CafeCopy
  features: CafeFeatures
  programs: PublicProgram[]
}

/**
 * May this person see this café's page? Everyone may see an active café. A draft or
 * suspended café is visible ONLY to people who work at it (owner/staff preview).
 */
export async function canViewCafe(cafe: Cafe, viewerUserId: string | null | undefined) {
  if (cafe.status === 'active') return true
  if (!viewerUserId) return false
  const mine = await listStaffCafes(viewerUserId)
  return mine.some((c) => c.cafeId === cafe.id)
}

/**
 * Loads a café's public page data by slug, or null if there's no such café OR the
 * viewer isn't allowed to see it (a hidden draft looks exactly like a missing café).
 */
export async function loadPublicCafe(
  slug: string,
  viewerUserId?: string | null,
): Promise<PublicCafe | null> {
  const cafe = await findCafeBySlug(slug)
  if (!cafe || !(await canViewCafe(cafe, viewerUserId))) return null

  // 🔒 From here on, cafe.id was resolved by the server: safe to use with forCafe().
  const programs = await forCafe(cafe.id).select(rewardPrograms, {
    where: eq(rewardPrograms.active, true),
    orderBy: [asc(rewardPrograms.sortOrder), asc(rewardPrograms.createdAt)],
  })

  return {
    slug: cafe.slug,
    name: cafe.name,
    status: cafe.status,
    logoUrl: cafe.logoUrl,
    stampUrl: cafe.stampUrl,
    theme: parseTheme(cafe.theme),
    layout: parseLayout(cafe.layout),
    copy: parseCopy(cafe.copy),
    features: parseFeatures(cafe.features),
    programs: programs.map((p) => ({
      id: p.id,
      name: p.name,
      needed: p.needed,
      reward: p.reward,
    })),
  }
}
