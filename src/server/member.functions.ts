/**
 * Customer server functions: "my card at this café".
 * The café comes from the slug, the person from the session cookie (see session.ts).
 * Nothing here accepts a café id, member id or phone number from the browser.
 */
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { memberProgress } from './db/schema'
import { forCafe } from './db/tenant'
import { getMemberAccess, joinCurrentCafe, type MemberAccess } from './session'

export type MyCard =
  | { loggedIn: false }
  | {
      loggedIn: true
      /** Their own number, to show "Connecté·e: 819 555-0101". */
      phone: string
      /** Stamps on the card, per program id. */
      progress: Record<string, number>
      /** Rewards waiting to be used, per program id. */
      rewardsAvailable: Record<string, number>
    }

async function toCard(access: MemberAccess | null): Promise<MyCard> {
  if (!access) return { loggedIn: false }
  if (!access.member) {
    return { loggedIn: true, phone: access.phone, progress: {}, rewardsAvailable: {} }
  }

  // 🔒 access.cafe.id was resolved on the server from the slug; memberId from the session.
  const rows = await forCafe(access.cafe.id).select(memberProgress, {
    where: eq(memberProgress.memberId, access.member.id),
  })
  return {
    loggedIn: true,
    phone: access.phone,
    progress: Object.fromEntries(rows.map((r) => [r.programId, r.count])),
    rewardsAvailable: Object.fromEntries(rows.map((r) => [r.programId, r.rewardsAvailable])),
  }
}

const slugInput = z.object({ slug: z.string().max(100) })

/** The logged-in customer's card at this café (read only). */
export const getMyCard = createServerFn({ method: 'GET' })
  .validator(slugInput)
  .handler(async ({ data }) => toCard(await getMemberAccess(data.slug)))

/** Called right after the SMS code is accepted: joins this café if needed. */
export const joinMyCafe = createServerFn({ method: 'POST' })
  .validator(slugInput)
  .handler(async ({ data }) => toCard(await joinCurrentCafe(data.slug)))
