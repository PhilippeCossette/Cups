/**
 * 🔒 TENANT LOCK: the only door to café data.
 *
 *   const cafeDb = forCafe(cafeId)            // cafeId resolved on the SERVER
 *   await cafeDb.select(members)              // only this café's members
 *   await cafeDb.insert(members, { phone })   // cafe_id is set for you
 *
 * How it protects us:
 * - select / update / delete: `cafe_id = <this café>` is always ANDed into the WHERE.
 * - insert: `cafe_id` is always overwritten with this café's id, whatever the caller passed.
 * - update: `cafe_id` is removed from the values, so a row can never be moved to another café.
 * - update / delete REQUIRE a where: no accidental "update every member of this café".
 * - Only tenant tables are accepted (TypeScript error otherwise).
 *
 * The database adds a second lock behind this one: composite foreign keys make it
 * impossible to link a member or program of café B to a row of café A.
 */
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { and, eq, sql, type InferInsertModel, type InferSelectModel, type SQL } from 'drizzle-orm'
import type { PgColumn, PgDatabase, PgTable } from 'drizzle-orm/pg-core'
import type { PostgresJsQueryResultHKT } from 'drizzle-orm/postgres-js'
import { z } from 'zod'
import { slugFormatSchema } from '../../lib/slug.ts'
import { authSchema, orgMembers, organization } from './auth-schema.ts'
import { db } from './index.ts'
import { cafes, memberProgress, members, rewardPrograms, stampEvents, stripeEvents } from './schema.ts'
import type * as schema from './schema.ts'

/** Every table that holds café-owned rows. Add new tenant tables here. */
export const tenantTables = [members, rewardPrograms, memberProgress, stampEvents] as const
export type TenantTable = (typeof tenantTables)[number]

/** Values for an insert: everything except cafe_id, which forCafe sets itself. */
export type TenantInsert<T extends TenantTable> = Omit<InferInsertModel<T>, 'cafeId'>
/** Values for an update: cafe_id and id can't be changed. */
export type TenantUpdate<T extends TenantTable> = Partial<Omit<InferInsertModel<T>, 'cafeId' | 'id'>>

export type Cafe = InferSelectModel<typeof cafes>

/** The café settings an owner may change (dashboard / onboarding). */
export const CAFE_SETTINGS_FIELDS = [
  'name',
  'logoUrl',
  'stampUrl',
  'theme',
  'layout',
  'copy',
  'features',
  'info',
  'onboardedAt',
] as const
export type CafeSettingsUpdate = Partial<
  Pick<InferInsertModel<typeof cafes>, (typeof CAFE_SETTINGS_FIELDS)[number]>
>

/**
 * What the BILLING code may change on a café (Stripe webhook / Checkout), and nothing
 * else may: the owner settings above can never touch these, so an owner can't publish
 * their own café without paying. `status` is here because publishing IS billing.
 */
export const CAFE_BILLING_FIELDS = [
  'status',
  'stripeCustomerId',
  'stripeSubscriptionId',
  'subscriptionStatus',
  'subscriptionPeriodEnd',
  'subscriptionEventAt',
] as const
export type CafeBillingUpdate = Partial<
  Pick<InferInsertModel<typeof cafes>, (typeof CAFE_BILLING_FIELDS)[number]>
>

export type SelectOptions = {
  where?: SQL
  orderBy?: (PgColumn | SQL)[]
  limit?: number
}

export interface CafeDb {
  /** The café every query is locked to. */
  readonly cafeId: string
  /** This café's own row (branding, copy, features...). */
  getCafe(): Promise<Cafe | undefined>
  /**
   * Changes this café's own settings. Only the fields in CafeSettingsUpdate can change:
   * never its id, slug, organization or status (publishing is a separate, paid step).
   */
  updateCafe(values: CafeSettingsUpdate): Promise<Cafe | undefined>
  /**
   * BILLING ONLY (src/server/billing.ts): changes this café's status and Stripe fields.
   * Never call it from a settings/dashboard action.
   */
  updateBilling(values: CafeBillingUpdate): Promise<Cafe | undefined>
  select<T extends TenantTable>(table: T, options?: SelectOptions): Promise<InferSelectModel<T>[]>
  insert<T extends TenantTable>(
    table: T,
    values: TenantInsert<T> | TenantInsert<T>[],
  ): Promise<InferSelectModel<T>[]>
  update<T extends TenantTable>(
    table: T,
    values: TenantUpdate<T>,
    where: SQL,
  ): Promise<InferSelectModel<T>[]>
  delete<T extends TenantTable>(table: T, where: SQL): Promise<InferSelectModel<T>[]>
  /** Run several queries atomically (all succeed or none). Still locked to this café. */
  transaction<R>(fn: (tx: CafeDb) => Promise<R>): Promise<R>
}

export class TenantError extends Error {
  override name = 'TenantError'
}

/** Works for both the main client and a transaction (`tx`). */
type Client = PgDatabase<PostgresJsQueryResultHKT, typeof schema>

const cafeIdSchema = z.uuid()

/**
 * Returns a database handle locked to one café.
 * `cafeId` MUST come from the server (the user's organization, or the café resolved
 * from the URL slug/domain), never from the request body or query string.
 */
export function forCafe(cafeId: string): CafeDb {
  const parsed = cafeIdSchema.safeParse(cafeId)
  if (!parsed.success) {
    throw new TenantError(`forCafe() needs a valid café id, got: ${JSON.stringify(cafeId)}`)
  }
  return scoped(db, parsed.data)
}

/** Café slugs: lowercase letters, digits and single dashes (e.g. `sacre-coeur`). */
export const cafeSlugSchema = slugFormatSchema

/**
 * Finds a café by its public slug (customer app: `/$slug`).
 * This is how the customer app RESOLVES which café it is serving; the returned
 * `id` is then the server-side cafeId to pass to forCafe(). Returns undefined for an
 * unknown or malformed slug (no query is run for a malformed one).
 */
export async function findCafeBySlug(slug: string): Promise<Cafe | undefined> {
  const parsed = cafeSlugSchema.safeParse(slug)
  if (!parsed.success) return undefined
  const [row] = await db.select().from(cafes).where(eq(cafes.slug, parsed.data)).limit(1)
  return row
}

/* ───────────── Platform lookups (resolve WHICH café, before forCafe) ───────────── */

/**
 * Finds the café linked to a Better Auth organization (dashboard / staff page).
 * The organization id comes from the user's server-side session, never from the client.
 */
export async function findCafeByOrganizationId(organizationId: string): Promise<Cafe | undefined> {
  if (!organizationId) return undefined
  const [row] = await db
    .select()
    .from(cafes)
    .where(eq(cafes.organizationId, organizationId))
    .limit(1)
  return row
}

export type StaffCafe = {
  cafeId: string
  cafeName: string
  cafeSlug: string
  cafeStatus: Cafe['status']
  cafeOnboardedAt: Date | null
  organizationId: string
  role: string
}

/**
 * Every café a user works at, with their role there. Only organizations that are
 * linked to a café count: an organization without a café gives no access to anything.
 */
export async function listStaffCafes(userId: string): Promise<StaffCafe[]> {
  if (!userId) return []
  return db
    .select({
      cafeId: cafes.id,
      cafeName: cafes.name,
      cafeSlug: cafes.slug,
      cafeStatus: cafes.status,
      cafeOnboardedAt: cafes.onboardedAt,
      organizationId: orgMembers.organizationId,
      role: orgMembers.role,
    })
    .from(orgMembers)
    .innerJoin(cafes, eq(cafes.organizationId, orgMembers.organizationId))
    .where(eq(orgMembers.userId, userId))
}

/**
 * PLATFORM ACTION (admin script only): links a café to its Better Auth organization.
 * Refuses to re-link a café that already has a different organization, so a café's
 * staff can never be swapped by accident.
 */
export async function linkCafeToOrganization(cafeId: string, organizationId: string) {
  const [cafe] = await db.select().from(cafes).where(eq(cafes.id, cafeId)).limit(1)
  if (!cafe) throw new TenantError(`No café with id ${cafeId}`)
  if (cafe.organizationId && cafe.organizationId !== organizationId) {
    throw new TenantError(`Café ${cafe.slug} is already linked to another organization`)
  }
  await db.update(cafes).set({ organizationId }).where(eq(cafes.id, cafeId))
}

/**
 * Is this link already used by a café OR by an organization? (A café's organization
 * uses the same slug, and both columns are unique.)
 */
export async function isCafeSlugTaken(slug: string): Promise<boolean> {
  const [cafe] = await db.select({ id: cafes.id }).from(cafes).where(eq(cafes.slug, slug)).limit(1)
  if (cafe) return true
  const [org] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, slug))
    .limit(1)
  return Boolean(org)
}

export type NewDraftCafe = Pick<
  InferInsertModel<typeof cafes>,
  'slug' | 'name' | 'organizationId' | 'theme' | 'copy' | 'layout' | 'features'
>

/**
 * PLATFORM ACTION (owner signup only): creates a café as a DRAFT, already linked to the
 * organization created for its owner. Status is forced to `draft` here: only a paid
 * subscription (step C) may make a café active.
 */
export async function createDraftCafe(values: NewDraftCafe): Promise<Cafe> {
  const [row] = await db
    .insert(cafes)
    .values({ ...values, status: 'draft' })
    .returning()
  if (!row) throw new TenantError('Could not create the café')
  return row
}

/* ───────────── Stripe (billing webhook) ───────────── */

/** What the Stripe webhook may do inside one event's transaction. */
export type StripeEventTx = {
  /**
   * The café that owns a Stripe customer. The id comes from a VERIFIED Stripe event and
   * only matches a customer WE stored when that café started Checkout.
   */
  findCafeByStripeCustomerId(customerId: string): Promise<Cafe | undefined>
  /** A café handle bound to this same transaction. */
  forCafe(cafeId: string): CafeDb
}

/**
 * PLATFORM ACTION (Stripe webhook only): handles one Stripe event exactly once.
 * In ONE transaction: records the event id, then runs `apply`. If the id was already
 * recorded, `apply` doesn't run and this returns `{ duplicate: true }`. If `apply` throws,
 * nothing is recorded either, so Stripe's retry gets a clean second chance.
 * Two deliveries of the same event at the same moment: the second waits on the first's
 * row lock, then sees it as a duplicate.
 */
export async function handleStripeEventOnce<R>(
  event: { id: string; type: string },
  apply: (tx: StripeEventTx) => Promise<R>,
): Promise<{ duplicate: true } | { duplicate: false; result: R }> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(stripeEvents)
      .values({ id: event.id, type: event.type })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id })
    if (inserted.length === 0) return { duplicate: true as const }

    const result = await apply({
      async findCafeByStripeCustomerId(customerId) {
        if (!customerId) return undefined
        const [row] = await tx
          .select()
          .from(cafes)
          .where(eq(cafes.stripeCustomerId, customerId))
          .limit(1)
        return row
      },
      forCafe(cafeId) {
        const parsed = cafeIdSchema.safeParse(cafeId)
        if (!parsed.success) throw new TenantError(`Invalid café id: ${JSON.stringify(cafeId)}`)
        return scoped(tx, parsed.data)
      },
    })
    return { duplicate: false as const, result }
  })
}

/**
 * Better Auth's database access. It only receives Better Auth's own tables
 * (users, sessions, organizations), never the café tables, so it can't reach café data.
 */
export function betterAuthDatabase() {
  return drizzleAdapter(db, { provider: 'pg', schema: authSchema })
}

/* ───────────── The scoped handle ───────────── */

function scoped(client: Client, cafeId: string): CafeDb {
  /**
   * `cafe_id = <café> AND (<caller's where>)`.
   * The extra parentheses matter: without them, a caller's raw `sql\`a OR b\`` would
   * become `cafe_id = X AND a OR b`, and `OR b` would match rows of every café.
   */
  const inCafe = (table: TenantTable, where?: SQL) =>
    where ? and(eq(table.cafeId, cafeId), sql`(${where})`) : eq(table.cafeId, cafeId)

  /** Updates this café's own row, keeping only the allowed fields. */
  async function updateOwnRow(values: object, allowed: readonly string[]) {
    // Allowlist at runtime too, even if something was forced in with `as any`.
    const safe = Object.fromEntries(Object.entries(values).filter(([key]) => allowed.includes(key)))
    if (Object.keys(safe).length === 0) {
      const [row] = await client.select().from(cafes).where(eq(cafes.id, cafeId)).limit(1)
      return row
    }
    const [row] = await client
      .update(cafes)
      .set(safe as never)
      .where(eq(cafes.id, cafeId))
      .returning()
    return row
  }

  // Drizzle's types can't follow a generic table through the query builder, so we
  // check the table type at the method boundary (see CafeDb) and cast inside.
  // The casts don't change what SQL runs; they only tell TypeScript the row type.
  return {
    cafeId,

    async getCafe() {
      const [row] = await client.select().from(cafes).where(eq(cafes.id, cafeId)).limit(1)
      return row
    },

    updateCafe(values) {
      return updateOwnRow(values, CAFE_SETTINGS_FIELDS)
    },

    updateBilling(values) {
      return updateOwnRow(values, CAFE_BILLING_FIELDS)
    },

    async select(table, options = {}) {
      let query = client
        .select()
        .from(table as PgTable)
        .where(inCafe(table, options.where))
        .$dynamic()
      if (options.orderBy?.length) query = query.orderBy(...options.orderBy)
      if (options.limit !== undefined) query = query.limit(options.limit)
      return (await query) as never
    },

    async insert(table, values) {
      const list = Array.isArray(values) ? values : [values]
      if (list.length === 0) return []
      // `cafeId` goes LAST so it overwrites anything the caller tried to sneak in.
      const rows = list.map((v) => ({ ...v, cafeId }))
      return (await client.insert(table).values(rows as never).returning()) as never
    },

    async update(table, values, where) {
      // Drop cafe_id and id even if they were forced in with `as any`.
      const { cafeId: _cafeId, id: _id, ...safe } = values as Record<string, unknown>
      return (await client
        .update(table)
        .set(safe as never)
        .where(inCafe(table, where))
        .returning()) as never
    },

    async delete(table, where) {
      return (await client.delete(table).where(inCafe(table, where)).returning()) as never
    },

    async transaction(fn) {
      return client.transaction((tx) => fn(scoped(tx, cafeId)))
    },
  }
}
