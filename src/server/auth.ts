/**
 * Better Auth configuration: who can log in, and how.
 *
 *   Owners & staff → email + password. No public sign-up: accounts are created with
 *                    `npm run admin:add-user` (scripts/add-user.ts).
 *   Customers      → phone number + SMS code. Their account is created on first login.
 *
 * Each café is an Better Auth "organization". Its people have a role: `owner` or `staff`.
 * WHICH café a request is about is decided in ./session.ts, never here and never by the client.
 *
 * SMS: until Twilio is connected, codes are printed in the server terminal in
 * development. In production, sending a code FAILS LOUDLY instead of silently doing nothing.
 */
import { betterAuth } from 'better-auth'
import { organization, phoneNumber } from 'better-auth/plugins'
import { createAccessControl } from 'better-auth/plugins/access'
import {
  defaultStatements,
  memberAc,
  ownerAc,
} from 'better-auth/plugins/organization/access'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { betterAuthDatabase } from './db/tenant.ts'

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
    // Nobody can create an owner/staff account from the website.
    disableSignUp: true,
    minPasswordLength: 10,
  },

  // Endpoints we don't use are switched off (less surface to attack).
  disabledPaths: [
    '/sign-in/phone-number', // phone + PASSWORD: customers have no password
    '/phone-number/request-password-reset',
    '/phone-number/reset-password',
  ],

  rateLimit: {
    // On in production (Better Auth's default). Stricter limits on the sensitive routes.
    customRules: {
      '/phone-number/send-otp': { window: 60, max: 3 },
      '/phone-number/verify': { window: 60, max: 10 },
      '/sign-in/email': { window: 60, max: 5 },
    },
  },

  plugins: [
    organization({
      // Only `npm run admin:add-user` (server side) creates cafés' organizations.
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
