import { sql } from "drizzle-orm"
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
  unique,
  foreignKey,
  check,
} from "drizzle-orm/pg-core"

/* ───────────── Shared ───────────── */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
}

/* ───────────── JSON types ───────────── */

export type CafeTheme = {
  primary: string
  primaryForeground: string
  background: string
  foreground: string
  card: string
  radius: string
  fontHeading: string
  fontBody: string
}

export type CafeCopy = {
  clubName: string
  pointsWord: string
  welcome: string
}

/** The kinds of blocks a café page can show. The catalog (labels, variants) is in src/lib/blocks.ts. */
export type BlockType = "hero" | "punchcard" | "news" | "hours" | "contact" | "social" | "about"

/** One block on a café page: which block, which look (variant). `id` keeps drag & drop stable. */
export type BlockInstance = { id: string; type: BlockType; variant: string }

/** Opening hours for one day. `open`/`close` are "HH:MM" (24 h). */
export type DayHours = { closed: boolean; open: string; close: string }

/** Social accounts, stored as handles (never raw URLs): we build the links ourselves. */
export type CafeSocials = { instagram?: string; facebook?: string; tiktok?: string; website?: string }

/**
 * The café's practical info, shown by the info blocks. Stored apart from the layout so
 * removing a block and adding it back doesn't lose what the owner typed.
 */
export type CafeInfo = {
  about?: string
  address?: string
  phone?: string
  /** 7 entries: index 0 = lundi … 6 = dimanche. */
  hours?: DayHours[]
  socials?: CafeSocials
}

export type CafeFeatures = {
  news?: boolean
  walletPass?: boolean
  sms?: boolean
}

/* ───────────── Enums ───────────── */

export const countTypeEnum = pgEnum("count_type", ["any_purchase", "category", "item"])

export const stampEventTypeEnum = pgEnum("stamp_event_type", ["earn", "redeem", "adjust"])

export const stampSourceEnum = pgEnum("stamp_source", ["square", "staff", "qr_link", "system"])

/**
 * draft     → being set up by its owner; hidden from the public (only its staff can preview it)
 * active    → published (subscription paid); visible at /<slug>
 * suspended → was active, subscription stopped; hidden again
 */
export const cafeStatusEnum = pgEnum("cafe_status", ["draft", "active", "suspended"])
export type CafeStatus = (typeof cafeStatusEnum.enumValues)[number]

/* ───────────── cafes (the tenant itself) ───────────── */

export const cafes = pgTable("cafes", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: text("organization_id").unique(), // Better Auth organization
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  status: cafeStatusEnum("status").notNull().default("draft"),
  logoUrl: text("logo_url"),
  stampUrl: text("stamp_url"),
  theme: jsonb("theme").$type<CafeTheme>().notNull(),
  layout: jsonb("layout")
    .$type<BlockInstance[]>()
    .notNull()
    .default([{ type: "hero" }, { type: "punchcard" }] as unknown as BlockInstance[]),
  copy: jsonb("copy").$type<CafeCopy>().notNull(),
  features: jsonb("features").$type<CafeFeatures>().notNull().default({}),
  info: jsonb("info").$type<CafeInfo>().notNull().default({}),
  /** When the owner finished the setup wizard. Null = still to do. */
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }),

  /* Billing (Stripe). Written ONLY by the billing code (forCafe().updateBilling), never by
     the owner settings. A webhook finds its café through stripeCustomerId. */
  /** Created the first time the owner starts Checkout (`cus_...`). */
  stripeCustomerId: text("stripe_customer_id").unique(),
  /** The café's subscription (`sub_...`), once Stripe has created it. */
  stripeSubscriptionId: text("stripe_subscription_id"),
  /** Stripe's own subscription status, as received (trialing, active, past_due...). */
  subscriptionStatus: text("subscription_status"),
  /** End of the trial while trialing, else end of the current paid period. */
  subscriptionPeriodEnd: timestamp("subscription_period_end", { withTimezone: true }),
  /** When Stripe created the last subscription event we applied: older events are ignored. */
  subscriptionEventAt: timestamp("subscription_event_at", { withTimezone: true }),
  ...timestamps,
})

/* ───────────── stripe_events (platform log, NOT tenant data) ───────────── */

/**
 * Every Stripe webhook event we have handled, by Stripe's event id. Makes the webhook
 * idempotent: an event id that's already here is skipped. Belongs to the platform, not
 * to a café, so it has no cafe_id (it's never shown to anyone).
 */
export const stripeEvents = pgTable("stripe_events", {
  id: text("id").primaryKey(), // evt_...
  type: text("type").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
})

/* ───────────── members ───────────── */

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id")
      .notNull()
      .references(() => cafes.id, { onDelete: "cascade" }),
    phone: text("phone").notNull(), // E.164, e.g. +18195551234
    name: text("name"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("members_cafe_phone_uq").on(t.cafeId, t.phone),
    unique("members_id_cafe_uq").on(t.id, t.cafeId), // target for composite FKs 🔒
  ]
)

/* ───────────── reward_programs ───────────── */

export const rewardPrograms = pgTable(
  "reward_programs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id")
      .notNull()
      .references(() => cafes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    countType: countTypeEnum("count_type").notNull().default("any_purchase"),
    countRef: text("count_ref"), // Square catalog category/item ID; null for any_purchase
    needed: integer("needed").notNull(),
    reward: text("reward").notNull(),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index("reward_programs_cafe_idx").on(t.cafeId),
    unique("reward_programs_id_cafe_uq").on(t.id, t.cafeId), // target for composite FKs 🔒
    check("reward_programs_needed_positive", sql`${t.needed} > 0`),
    check(
      "reward_programs_count_ref_required",
      sql`${t.countType} = 'any_purchase' OR ${t.countRef} IS NOT NULL`
    ),
  ]
)

/* ───────────── member_progress (cache of totals) ───────────── */

export const memberProgress = pgTable(
  "member_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id")
      .notNull()
      .references(() => cafes.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").notNull(),
    programId: uuid("program_id").notNull(),
    count: integer("count").notNull().default(0),
    rewardsAvailable: integer("rewards_available").notNull().default(0),
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    uniqueIndex("member_progress_member_program_uq").on(t.memberId, t.programId),
    index("member_progress_cafe_idx").on(t.cafeId),
    // 🔒 member and program must belong to the same café as this row
    foreignKey({
      name: "member_progress_member_same_cafe_fk",
      columns: [t.memberId, t.cafeId],
      foreignColumns: [members.id, members.cafeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "member_progress_program_same_cafe_fk",
      columns: [t.programId, t.cafeId],
      foreignColumns: [rewardPrograms.id, rewardPrograms.cafeId],
    }).onDelete("cascade"),
    check("member_progress_count_non_negative", sql`${t.count} >= 0`),
    check("member_progress_rewards_non_negative", sql`${t.rewardsAvailable} >= 0`),
  ]
)

/* ───────────── stamp_events (ledger / history) ───────────── */

export const stampEvents = pgTable(
  "stamp_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cafeId: uuid("cafe_id")
      .notNull()
      .references(() => cafes.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").notNull(),
    programId: uuid("program_id").notNull(),
    type: stampEventTypeEnum("type").notNull(),
    amount: integer("amount").notNull(), // +1 earn, -9 redeem, +/- adjust
    source: stampSourceEnum("source").notNull(),
    squarePaymentId: text("square_payment_id"), // set when source = square
    note: text("note"),
    createdBy: text("created_by"), // Better Auth user id for staff actions
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("stamp_events_cafe_member_idx").on(t.cafeId, t.memberId),
    // Webhook idempotency: one earn per payment per program. NULLs (manual events) don't conflict.
    uniqueIndex("stamp_events_payment_program_uq").on(t.cafeId, t.squarePaymentId, t.programId),
    foreignKey({
      name: "stamp_events_member_same_cafe_fk",
      columns: [t.memberId, t.cafeId],
      foreignColumns: [members.id, members.cafeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "stamp_events_program_same_cafe_fk",
      columns: [t.programId, t.cafeId],
      foreignColumns: [rewardPrograms.id, rewardPrograms.cafeId],
    }).onDelete("cascade"),
    check("stamp_events_amount_non_zero", sql`${t.amount} <> 0`),
  ]
)
