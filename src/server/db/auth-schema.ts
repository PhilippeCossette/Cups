/**
 * Better Auth's tables: accounts, sessions, organizations (= cafés' staff teams).
 *
 * These are PLATFORM tables, not café data, so they have no `cafe_id` and don't go
 * through forCafe(). The link to a café is `cafes.organization_id` → `organization.id`.
 *
 * The columns match what Better Auth 1.7 asks for with our plugins (email/password,
 * organization, phone-number). If you add a Better Auth plugin later, it may need new
 * columns here (+ a migration).
 *
 * Naming: Better Auth calls the user↔organization link "member". We rename it to
 * `org_members` so it can't be confused with our `members` table (café customers).
 */
import { boolean, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

const createdAt = timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
const updatedAt = timestamp('updated_at', { withTimezone: true })
  .defaultNow()
  .notNull()
  .$onUpdate(() => new Date())

/** Everyone who can log in: owners, staff and customers. */
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // Customers who log in by phone get a placeholder address (see auth.ts).
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  phoneNumber: text('phone_number').unique(),
  phoneNumberVerified: boolean('phone_number_verified'),
  createdAt,
  updatedAt,
})

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    activeOrganizationId: text('active_organization_id'),
    createdAt,
    updatedAt,
  },
  (t) => [index('session_user_idx').on(t.userId)],
)

/** Login methods of a user. Passwords live here (hashed), never in `user`. */
export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt,
    updatedAt,
  },
  (t) => [index('account_user_idx').on(t.userId)],
)

/** Short-lived codes (SMS codes, password resets...). */
export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
)

/** One organization per café (its owner + staff). */
export const organization = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  metadata: text('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
})

/** Who works at which café, and as what (`owner` or `staff`). */
export const orgMembers = pgTable(
  'org_members',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('staff'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('org_members_organization_idx').on(t.organizationId),
    index('org_members_user_idx').on(t.userId),
  ],
)

export const invitation = pgTable(
  'invitation',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role'),
    status: text('status').notNull().default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt,
  },
  (t) => [
    index('invitation_organization_idx').on(t.organizationId),
    index('invitation_email_idx').on(t.email),
  ],
)

/**
 * The object handed to Better Auth's Drizzle adapter. The KEYS are Better Auth's model
 * names (`orgMember` because of the rename in auth.ts), the values are our tables.
 */
export const authSchema = {
  user,
  session,
  account,
  verification,
  organization,
  orgMember: orgMembers,
  invitation,
}
