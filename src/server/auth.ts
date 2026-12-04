/**
 * Better Auth configuration: who can log in, and how.
 *
 *   Owners & staff → email + password. Owners sign up themselves (/inscription) and must
 *                    VERIFY their email before they can log in. Staff are added by an
 *                    owner (invite codes: step D) or by `npm run admin:add-user`.
 *   Customers      → phone number + SMS code. Their account is created on first login.
 *
 * Each café is a Better Auth "organization". Its people have a role: `owner` or `staff`.
 * Users can't create organizations through Better Auth's own routes: a café (and its
 * organization) is only created by our createCafeForOwner (cafe-signup.ts).
 * WHICH café a request is about is decided in ./session.ts, never here and never by the client.
 *
 * SMS / email: until Twilio / Resend are connected, codes and links are printed in the
 * server terminal in development. In production, a missing provider FAILS LOUDLY.
 */
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { organization, phoneNumber } from 'better-auth/plugins'
import { createAccessControl } from 'better-auth/plugins/access'
import {
  defaultStatements,
  memberAc,
  ownerAc,
} from 'better-auth/plugins/organization/access'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { betterAuthDatabase } from './db/tenant.ts'
import { resetPasswordMessage, sendEmail, verifyEmailMessage } from './email.ts'

const isProduction = process.env.NODE_ENV === 'production'

const secret = process.env.BETTER_AUTH_SECRET
if (!secret || secret.length < 32) {
  throw new Error(
    'BETTER_AUTH_SECRET is missing or too short (32+ characters). See .env.example.',
  )
}

/**
 * North American numbers only, in E.164 form: +1 then 10 digits (area code can't start
 * with 0 or 1). Limiting the countries we text also limits SMS fraud ("SMS pumping"),
 * where bots request codes to expensive foreign numbers at our cost.
 */
export const PHONE_RE = /^\+1[2-9]\d{9}$/

/**
 * DEV/TEST ONLY: the last code sent to each number, so tests (and you) can read it.
 * Empty in production, where codes only ever go out by SMS.
 */
const devOutbox = new Map<string, string>()
export function lastDevCode(phone: string): string | undefined {
  return isProduction ? undefined : devOutbox.get(phone)
}

async function sendSmsCode(phone: string, code: string) {
  if (isProduction) {
    // TODO(Twilio): send the code. Until then, refuse loudly rather than pretend.
    throw new Error('SMS sending is not configured (Twilio). Phone login is unavailable.')
  }
  devOutbox.set(phone, code)
  // Printed on purpose in development so you can log in without Twilio.
  console.info(`\n📱 [DEV SMS] code for ${phone}: ${code}\n`)
}

/**
 * Customers log in with their phone only, but Better Auth needs an email per user.
 * `.invalid` is a domain reserved for "never real" addresses: nothing can be sent there.
 */
export function placeholderEmail(phone: string) {
  return `${phone.replace(/\D/g, '')}@phone.invalid`
}

/**
 * True for any `.invalid` address. Nobody may sign up or log in by email with one:
 * otherwise someone could sign up FIRST with `18195550101@phone.invalid` and block the
 * real owner of that phone number from ever logging in.
 */
export function isReservedEmail(email: unknown): boolean {
  return typeof email === 'string' && /\.invalid\.?$/i.test(email.trim())
}

/** Better Auth routes that take an email typed by someone. */
const EMAIL_ROUTES = new Set([
  '/sign-up/email',
  '/sign-in/email',
  '/request-password-reset',
  '/send-verification-email',
])

/**
 * Our two café roles, built from Better Auth's permission lists:
 * - owner: Better Auth's full owner rights, inside their OWN organization only
 * - staff: the minimum (can't manage people, invitations or settings)
 * Café data itself (members, stamps...) is protected by OUR checks in session.ts.
 */
const ac = createAccessControl(defaultStatements)
const roles = {
  owner: ac.newRole(ownerAc.statements),
  staff: ac.newRole(memberAc.statements),
}

export const auth = betterAuth({
  secret,
  baseURL: process.env.BETTER_AUTH_URL,
  database: betterAuthDatabase(),

  emailAndPassword: {
    enabled: true,
    // Owners sign up from /inscription. Customers never use this (phone login).
    disableSignUp: false,
    // No session until the email is confirmed. This also hides whether an email
    // already has an account: signing up again with it looks exactly like a new signup.
    requireEmailVerification: true,
    minPasswordLength: 10,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail(resetPasswordMessage(user.email, user.name, url))
    },
    resetPasswordTokenExpiresIn: 60 * 60,
    // A reset logs out every other device (someone who stole the old password is kicked out).
    revokeSessionsOnPasswordReset: true,
  },

  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail(verifyEmailMessage(user.email, user.name, url))
    },
    sendOnSignUp: true,
    // Logging in before verifying sends a fresh link (the first one may have expired).
    sendOnSignIn: true,
    // Clicking the link logs them in and continues to /creer.
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
  },

  // Endpoints we don't use are switched off (less surface to attack).
  disabledPaths: [
    '/sign-in/phone-number', // phone + PASSWORD: customers have no password
    '/phone-number/request-password-reset',
    '/phone-number/reset-password',
  ],

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (EMAIL_ROUTES.has(ctx.path) && isReservedEmail(ctx.body?.email)) {
        throw new APIError('BAD_REQUEST', { message: 'Adresse courriel invalide.' })
      }
    }),
  },

  rateLimit: {
    // On in production (Better Auth's default). Stricter limits on the sensitive routes.
    customRules: {
      '/phone-number/send-otp': { window: 60, max: 3 },
      '/phone-number/verify': { window: 60, max: 10 },
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60, max: 3 },
      '/request-password-reset': { window: 60, max: 3 },
      '/send-verification-email': { window: 60, max: 3 },
      '/reset-password': { window: 60, max: 5 },
    },
  },

  plugins: [
    organization({
      // Only OUR server code creates cafés' organizations (cafe-signup.ts, admin script).
      allowUserToCreateOrganization: false,
      disableOrganizationDeletion: true,
      ac,
      roles,
      creatorRole: 'owner',
      schema: { member: { modelName: 'orgMember' } },
    }),

    phoneNumber({
      otpLength: 6,
      expiresIn: 5 * 60,
      allowedAttempts: 3,
      phoneNumberValidator: (phone) => PHONE_RE.test(phone),
      sendOTP: ({ phoneNumber: phone, code }) => sendSmsCode(phone, code),
      // First successful code = account created (customers never "sign up").
      signUpOnVerification: {
        getTempEmail: placeholderEmail,
        getTempName: () => '',
      },
    }),

    // Must stay LAST: lets Better Auth set its cookies from TanStack Start server functions.
    tanstackStartCookies(),
  ],
})

export type AuthSession = typeof auth.$Infer.Session
