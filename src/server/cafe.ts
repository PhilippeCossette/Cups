/**
 * Resolve the current café on the SERVER.
 *
 * Customer app: the café comes from the URL slug (later also custom domains).
 * Dashboard/staff (Phase 2): it will come from the logged-in user's organization.
 */
import { asc, eq } from 'drizzle-orm'
import {
  parseCopy,
  parseFeatures,
  parseLayout,
  parseTheme,
} from '#/lib/cafe-config'
import type { CafeCopy, CafeFeatures, CafeTheme, Section, ThemePackName } from '#/server/db/schema'
import { rewardPrograms } from '#/server/db/schema'
import { findCafeBySlug, forCafe } from '#/server/db/tenant'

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
  logoUrl: string | null
  stampUrl: string | null
  themePack: ThemePackName
  theme: CafeTheme
  layout: Section[]
  copy: CafeCopy
  features: CafeFeatures
  programs: PublicProgram[]
}

/** Loads a café's public page data by slug, or null if there's no such café. */
export async function loadPublicCafe(slug: string): Promise<PublicCafe | null> {
  const cafe = await findCafeBySlug(slug)
  if (!cafe) return null

  // 🔒 From here on, cafe.id was resolved by the server: safe to use with forCafe().
  const programs = await forCafe(cafe.id).select(rewardPrograms, {
    where: eq(rewardPrograms.active, true),
    orderBy: [asc(rewardPrograms.sortOrder), asc(rewardPrograms.createdAt)],
  })

  return {
    slug: cafe.slug,
    name: cafe.name,
    logoUrl: cafe.logoUrl,
    stampUrl: cafe.stampUrl,
    themePack: cafe.themePack,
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
