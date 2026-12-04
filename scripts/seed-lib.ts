/**
 * Demo data: Sacré Cœur (our first real client) + a fake second café.
 *
 * The second café exists to PROVE the product works for many cafés: very different
 * colors and fonts, different wording, a different block order, and its data must never mix with
 * Sacré Cœur's.
 *
 * Safe to re-run: cafés are matched by slug, programs by name, members by phone.
 * Running it twice updates the rows instead of creating duplicates.
 */
import { and, eq } from 'drizzle-orm'
// Creating a café is a platform action (no café owns it yet), so it uses the raw client,
// like the test helpers. Everything inside a café goes through forCafe().
import { db } from '../src/server/db/index.ts'
import {
  cafes,
  memberProgress,
  members,
  rewardPrograms,
  stampEvents,
  type CafeCopy,
  type CafeFeatures,
  type CafeTheme,
  type BlockInstance,
  type CafeInfo,
} from '../src/server/db/schema.ts'
import { forCafe } from '../src/server/db/tenant.ts'

/** Marks the stamp events this script creates, so a re-run can replace them. */
export const SEED_NOTE = 'Données de démo (seed)'

/**
 * Placeholders until Square is connected (Phase 3): the real values are the café's
 * Square catalog category IDs, set from the dashboard.
 */
export const PLACEHOLDER_COFFEE_CATEGORY = 'PLACEHOLDER_SQUARE_CATEGORY_COFFEE'
export const PLACEHOLDER_BAGS_CATEGORY = 'PLACEHOLDER_SQUARE_CATEGORY_BAGS'

type SeedProgram = {
  name: string
  countType: 'any_purchase' | 'category' | 'item'
  countRef: string | null
  needed: number
  reward: string
  sortOrder: number
}

type SeedMember = {
  phone: string // 555-01xx numbers are reserved for fiction: they never reach a real person
  name: string
  /** Stamps per program name. */
  stamps: Record<string, number>
}

type SeedCafe = {
  slug: string
  name: string
  theme: CafeTheme
  layout: BlockInstance[]
  info: CafeInfo
  copy: CafeCopy
  features: CafeFeatures
  programs: SeedProgram[]
  members: SeedMember[]
}

export const SEED_CAFES: SeedCafe[] = [
  {
    slug: 'sacre-coeur',
    name: 'Sacré Cœur Café',
    theme: {
      // Their brand is red. #B3202A is a placeholder deep café red: swap in their exact hex.
      primary: '#B3202A',
      primaryForeground: '#FFFFFF',
      background: '#FBF6F1', // warm cream
      foreground: '#2A1A17', // espresso brown, softer than black
      card: '#FFFFFF',
      radius: '1rem',
      fontHeading: 'Fraunces',
      fontBody: 'Inter',
    },
    layout: [
      { id: 'hero', type: 'hero', variant: 'centered' },
      { id: 'punchcard', type: 'punchcard', variant: 'classic' },
      { id: 'hours', type: 'hours', variant: 'list' },
      { id: 'news', type: 'news', variant: 'list' },
      { id: 'social', type: 'social', variant: 'buttons' },
    ],
    // Placeholder info until the café sets its own from the dashboard.
    info: {
      about: 'Café de quartier, torréfaction locale et pâtisseries maison.',
      address: '1 rue Exemple, Trois-Rivières, QC',
      hours: [
        { closed: false, open: '07:00', close: '17:00' },
        { closed: false, open: '07:00', close: '17:00' },
        { closed: false, open: '07:00', close: '17:00' },
        { closed: false, open: '07:00', close: '17:00' },
        { closed: false, open: '07:00', close: '18:00' },
        { closed: false, open: '08:00', close: '16:00' },
        { closed: true, open: '08:00', close: '16:00' },
      ],
      socials: { instagram: 'sacrecoeurcafe' },
    },
    copy: {
      clubName: 'Le Club Sacré Cœur',
      pointsWord: 'grains',
      welcome: 'Ton café de quartier à Trois-Rivières. Merci d’être un habitué ♥',
    },
    features: { news: true },
    programs: [
      {
        name: 'Carte café',
        countType: 'category',
        countRef: PLACEHOLDER_COFFEE_CATEGORY,
        needed: 9,
        reward: '1 café gratuit',
        sortOrder: 0,
      },
      {
        name: 'Sacs de café',
        countType: 'category',
        countRef: PLACEHOLDER_BAGS_CATEGORY,
        needed: 5,
        reward: '1 sac gratuit',
        sortOrder: 1,
      },
    ],
    members: [
      { phone: '+18195550101', name: 'Julie Tremblay', stamps: { 'Carte café': 7, 'Sacs de café': 2 } },
      { phone: '+18195550102', name: 'Marc Gagnon', stamps: { 'Carte café': 3 } },
      { phone: '+18195550103', name: 'Sophie Côté', stamps: { 'Carte café': 8, 'Sacs de café': 4 } },
    ],
  },
  {
    slug: 'cafe-test-nord',
    name: 'Café Test Nord',
    theme: {
      // Deliberately the opposite of Sacré Cœur: dark, cool, sharp corners.
      primary: '#7DD3FC',
      primaryForeground: '#0B1220',
      background: '#0B1220',
      foreground: '#E5E7EB',
      card: '#111827',
      radius: '0.25rem',
      fontHeading: 'Space Grotesk',
      fontBody: 'Inter',
    },
    // Different order and no news module: page layout is data.
    layout: [
      { id: 'punchcard', type: 'punchcard', variant: 'compact' },
      { id: 'hero', type: 'hero', variant: 'banner' },
    ],
    info: {},
    copy: {
      clubName: 'Cercle Nord',
      pointsWord: 'points',
      welcome: 'Bienvenue au Cercle Nord.',
    },
    features: {},
    programs: [
      {
        name: 'Carte fidélité',
        countType: 'any_purchase',
        countRef: null,
        needed: 8,
        reward: '1 boisson offerte',
        sortOrder: 0,
      },
    ],
    members: [
      { phone: '+14185550101', name: 'Alex Martin', stamps: { 'Carte fidélité': 5 } },
      { phone: '+14185550102', name: 'Camille Roy', stamps: { 'Carte fidélité': 1 } },
      { phone: '+14185550103', name: 'Léa Bouchard', stamps: {} },
    ],
  },
]

function one<T>(rows: T[]): T {
  const row = rows[0]
  if (row === undefined) throw new Error('Expected a row, got none')
  return row
}

export type SeedSummary = { slug: string; cafeId: string; programs: number; members: number }

async function seedCafe(c: SeedCafe): Promise<SeedSummary> {
  // 1. The café row itself: insert, or update it if the slug already exists.
  const branding = {
    name: c.name,
    status: 'active' as const, // demo cafés are published
    onboardedAt: new Date(), // ...and already set up
    theme: c.theme,
    layout: c.layout,
    info: c.info,
    copy: c.copy,
    features: c.features,
  }
  const cafe = one(
    await db
      .insert(cafes)
      .values({ slug: c.slug, ...branding })
      .onConflictDoUpdate({ target: cafes.slug, set: { ...branding, updatedAt: new Date() } })
      .returning({ id: cafes.id }),
  )

  // 2. Everything inside the café, through the tenant lock, all-or-nothing.
  await forCafe(cafe.id).transaction(async (tx) => {
    const programIds = new Map<string, string>()
    for (const p of c.programs) {
      const [existing] = await tx.select(rewardPrograms, {
        where: eq(rewardPrograms.name, p.name),
        limit: 1,
      })
      const saved = existing
        ? one(await tx.update(rewardPrograms, p, eq(rewardPrograms.id, existing.id)))
        : one(await tx.insert(rewardPrograms, p))
      programIds.set(p.name, saved.id)
    }

    for (const m of c.members) {
      const [existing] = await tx.select(members, { where: eq(members.phone, m.phone), limit: 1 })
      const member = existing
        ? one(await tx.update(members, { name: m.name }, eq(members.id, existing.id)))
        : one(await tx.insert(members, { phone: m.phone, name: m.name }))

      for (const [programName, stamps] of Object.entries(m.stamps)) {
        const programId = programIds.get(programName)
        if (!programId) throw new Error(`Unknown program "${programName}" for ${m.name}`)

        // Ledger: replace the previous demo event with one "adjust" event of `stamps`.
        await tx.delete(
          stampEvents,
          and(
            eq(stampEvents.memberId, member.id),
            eq(stampEvents.programId, programId),
            eq(stampEvents.note, SEED_NOTE),
          )!,
        )
        if (stamps > 0) {
          await tx.insert(stampEvents, {
            memberId: member.id,
            programId,
            type: 'adjust',
            amount: stamps,
            source: 'system',
            note: SEED_NOTE,
          })
        }

        // Cached total, matching the ledger above.
        const progressWhere = and(
          eq(memberProgress.memberId, member.id),
          eq(memberProgress.programId, programId),
        )!
        const [progress] = await tx.select(memberProgress, { where: progressWhere, limit: 1 })
        if (progress) {
          await tx.update(memberProgress, { count: stamps, rewardsAvailable: 0 }, progressWhere)
        } else {
          await tx.insert(memberProgress, {
            memberId: member.id,
            programId,
            count: stamps,
            rewardsAvailable: 0,
          })
        }
      }
    }
  })

  return { slug: c.slug, cafeId: cafe.id, programs: c.programs.length, members: c.members.length }
}

/** Seeds every demo café. Refuses to run in production. */
export async function seed(): Promise<SeedSummary[]> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo data with NODE_ENV=production.')
  }
  const summary: SeedSummary[] = []
  for (const c of SEED_CAFES) summary.push(await seedCafe(c))
  return summary
}
