/**
 * Customer server functions: "my card at this café".
 * The café comes from the slug, the person from the session cookie (see session.ts).
 * Nothing here accepts a café id, member id or phone number from the browser.
 */
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { memberNameSchema } from '#/lib/member-name'
import { memberProgress } from './db/schema'
import { forCafe } from './db/tenant'
import {
  getMemberAccess,
  joinCurrentCafe,
  saveCurrentMemberName,
  type MemberAccess,
} from './session'

export type MyCard =
  | { loggedIn: false }
  | {
      loggedIn: true
      /** Their own number, to show "Connecté·e: 819 555-0101". */
      phone: string
      /** True once they have a member row at THIS café. */
      joined: boolean
      /** Their first name at this café. null → show the onboarding dialog. */
      name: string | null
      /** A name to pre-fill the onboarding field with (from their account), or null. */
      suggestedName: string | null
      /** When they joined THIS café (ISO date), for "Membre depuis…". null until they join. */
      memberSince: string | null
      /** Stamps on the card, per program id. */
      progress: Record<string, number>
      /** Rewards waiting to be used, per program id. */
      rewardsAvailable: Record<string, number>
    }

async function toCard(access: MemberAccess | null): Promise<MyCard> {
  if (!access) return { loggedIn: false }
  const who = {
    loggedIn: true as const,
    phone: access.phone,
    joined: access.member !== null,
    name: access.member?.name || null,
    suggestedName: access.accountName,
    memberSince: access.member?.createdAt.toISOString() ?? null,
  }
  if (!access.member) return { ...who, progress: {}, rewardsAvailable: {} }

  // 🔒 access.cafe.id was resolved on the server from the slug; memberId from the session.
  const rows = await forCafe(access.cafe.id).select(memberProgress, {
    where: eq(memberProgress.memberId, access.member.id),
  })
  return {
    ...who,
    progress: Object.fromEntries(rows.map((r) => [r.programId, r.count])),
    rewardsAvailable: Object.fromEntries(rows.map((r) => [r.programId, r.rewardsAvailable])),
  }
}

const slug = z.string().max(100)
const slugInput = z.object({ slug })

/** The logged-in customer's card at this café (read only). */
export const getMyCard = createServerFn({ method: 'GET' })
  .validator(slugInput)
  .handler(async ({ data }) => toCard(await getMemberAccess(data.slug)))

/** Called right after the SMS code is accepted: joins this café if needed. */
export const joinMyCafe = createServerFn({ method: 'POST' })
  .validator(slugInput)
  .handler(async ({ data }) => toCard(await joinCurrentCafe(data.slug)))

/** Onboarding: saves the customer's first name at this café. */
export const saveMyName = createServerFn({ method: 'POST' })
  .validator(z.object({ slug, name: memberNameSchema }))
  .handler(async ({ data }) => toCard(await saveCurrentMemberName(data.slug, data.name)))
