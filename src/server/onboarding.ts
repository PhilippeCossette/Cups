/**
 * Owner onboarding (setup wizard): read and save each step for ONE café.
 *
 * 🔒 Every function takes a `cafeId` that the caller already resolved and authorized
 * (requireStaff(['owner']) in onboarding.functions.ts), and touches data only through
 * forCafe(cafeId). Kept apart from the server functions so tests can call them directly.
 */
import { randomUUID } from 'node:crypto'
import { asc, eq, inArray } from 'drizzle-orm'
import { applyFeatures, parseLayout, type FeatureBlock } from '../lib/blocks.ts'
import { parseCopy, parseFeatures, parseTheme } from '../lib/cafe-config.ts'
import { parseInfo } from '../lib/cafe-info.ts'
import { programsInput, type ProgramsInput } from '../lib/programs.ts'
import { cafePath } from '../lib/slug.ts'
import type { BlockInstance, CafeCopy, CafeInfo, CafeStatus, CafeTheme } from './db/schema.ts'
import { rewardPrograms } from './db/schema.ts'
import { hasSubscription } from './billing.ts'
import { forCafe, TenantError } from './db/tenant.ts'
import { createPreviewToken } from './preview-token.ts'
import { checkImage, putPublicObject } from './storage.ts'

export type OnboardingProgram = { id: string; name: string; needed: number; reward: string }

export type OnboardingState = {
  name: string
  slug: string
  status: CafeStatus
  logoUrl: string | null
  stampUrl: string | null
  theme: CafeTheme
  layout: BlockInstance[]
  copy: CafeCopy
  info: CafeInfo
  programs: OnboardingProgram[]
  onboarded: boolean
  /** A Subscription exists (any status): the last step must not offer "Publier". */
  hasSubscription: boolean
  /** A signed link to view the café (even as a draft) on another device, for 24 h. */
  previewPath: string
}

async function requireCafe(cafeId: string) {
  const cafe = await forCafe(cafeId).getCafe()
  if (!cafe) throw new TenantError(`No café ${cafeId}`)
  return cafe
}

/** Everything the wizard needs to show, in its validated form. */
export async function loadOnboarding(cafeId: string): Promise<OnboardingState> {
  const db = forCafe(cafeId)
  const cafe = await requireCafe(cafeId)
  const programs = await db.select(rewardPrograms, {
    where: eq(rewardPrograms.active, true),
    orderBy: [asc(rewardPrograms.sortOrder), asc(rewardPrograms.createdAt)],
  })
  return {
    name: cafe.name,
    slug: cafe.slug,
    status: cafe.status,
    logoUrl: cafe.logoUrl,
    stampUrl: cafe.stampUrl,
    theme: parseTheme(cafe.theme),
    layout: parseLayout(cafe.layout),
    copy: parseCopy(cafe.copy),
    info: parseInfo(cafe.info),
    programs: programs.map((p) => ({ id: p.id, name: p.name, needed: p.needed, reward: p.reward })),
    onboarded: cafe.onboardedAt !== null,
    hasSubscription: hasSubscription(cafe),
    previewPath: cafePath(cafe.slug, createPreviewToken(cafe.id)),
  }
}

/* ───────────── Step 1: logo ───────────── */

/** Checks and stores the logo, then points the café at it. Returns its URL. */
export async function setLogo(cafeId: string, bytes: Uint8Array): Promise<string> {
  const kind = checkImage(bytes) // throws UploadError with a readable message
  // Random file name: a new logo never shows an old cached one, and names can't be guessed.
  const url = await putPublicObject(`cafes/${cafeId}/logo-${randomUUID()}.${kind.ext}`, bytes, kind.mime)
  await forCafe(cafeId).updateCafe({ logoUrl: url })
  return url
}

export async function removeLogo(cafeId: string) {
  await forCafe(cafeId).updateCafe({ logoUrl: null })
}

/* ───────────── Step 2: features ───────────── */

/** Adds/removes the picked blocks on the page, keeping the order and looks already chosen. */
export async function saveFeatures(cafeId: string, picked: FeatureBlock[]): Promise<BlockInstance[]> {
  const cafe = await requireCafe(cafeId)
  const layout = applyFeatures(parseLayout(cafe.layout), picked)
  await forCafe(cafeId).updateCafe({
    layout,
    // The News module (posting from the dashboard) follows its block.
    features: { ...parseFeatures(cafe.features), news: picked.includes('news') },
  })
  return layout
}

/* ───────────── Step 3: loyalty programs ───────────── */

export { programsInput, type ProgramsInput }

/**
 * Makes the café's active programs match the wizard's list:
 * - an `id` of THIS café's program → updated (counting rules kept: they come from Square later)
 * - no id, or an id that isn't this café's → created ("every purchase counts" for now)
 * - programs no longer in the list → deleted while the café is a draft (no customer has
 *   stamps yet), only switched off once it's published (stamps are never lost)
 */
export async function savePrograms(cafeId: string, rawInput: unknown): Promise<OnboardingProgram[]> {
  const input = programsInput.parse(rawInput)
  const cafe = await requireCafe(cafeId)

  return forCafe(cafeId).transaction(async (tx) => {
    const existing = await tx.select(rewardPrograms)
    const existingIds = new Set(existing.map((p) => p.id))
    const kept: OnboardingProgram[] = []

    for (const [index, p] of input.programs.entries()) {
      const values = { name: p.name, needed: p.needed, reward: p.reward, sortOrder: index, active: true }
      const [row] =
        p.id && existingIds.has(p.id)
          ? await tx.update(rewardPrograms, values, eq(rewardPrograms.id, p.id))
          : await tx.insert(rewardPrograms, { ...values, countType: 'any_purchase', countRef: null })
      if (!row) throw new TenantError('Could not save a program')
      kept.push({ id: row.id, name: row.name, needed: row.needed, reward: row.reward })
    }

    const keptIds = new Set(kept.map((p) => p.id))
    const removed = existing.filter((p) => !keptIds.has(p.id)).map((p) => p.id)
    if (removed.length > 0) {
      if (cafe.status === 'draft') await tx.delete(rewardPrograms, inArray(rewardPrograms.id, removed))
      else await tx.update(rewardPrograms, { active: false }, inArray(rewardPrograms.id, removed))
    }

    await tx.updateCafe({ copy: { ...parseCopy(cafe.copy), pointsWord: input.pointsWord } })
    return kept
  })
}

/* ───────────── Steps 4–6: info, style, layout ───────────── */

export async function saveInfo(cafeId: string, info: CafeInfo) {
  await forCafe(cafeId).updateCafe({ info })
}

export async function saveStyle(cafeId: string, theme: CafeTheme) {
  await forCafe(cafeId).updateCafe({ theme })
}

export async function saveLayout(cafeId: string, layout: BlockInstance[]) {
  const cafe = await requireCafe(cafeId)
  await forCafe(cafeId).updateCafe({
    layout,
    // Same rule as saveFeatures: the News module follows its block.
    features: { ...parseFeatures(cafe.features), news: layout.some((b) => b.type === 'news') },
  })
}

/* ───────────── Step 7: done ───────────── */

export async function finishOnboarding(cafeId: string) {
  await forCafe(cafeId).updateCafe({ onboardedAt: new Date() })
}
