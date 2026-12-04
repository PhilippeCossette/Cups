/**
 * Server functions for owner signup (/creer). The user always comes from the session
 * cookie: nothing here accepts a user id, café id or organization id from the browser.
 */
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { checkCafeSlug, createCafeForOwner, createCafeInput, ownsACafe } from './cafe-signup'
import { currentSession } from './session'

export type SignupContext =
  | { state: 'LOGGED_OUT' }
  | { state: 'EMAIL_NOT_VERIFIED' }
  /** Already owns a café: /creer sends them to the dashboard. */
  | { state: 'HAS_CAFE' }
  | { state: 'READY'; firstName: string }

/** Where is this person in the signup flow? Used by /creer to decide what to show. */
export const getSignupContext = createServerFn({ method: 'GET' }).handler(
  async (): Promise<SignupContext> => {
    const session = await currentSession()
    if (!session) return { state: 'LOGGED_OUT' }
    if (!session.user.emailVerified) return { state: 'EMAIL_NOT_VERIFIED' }
    if (await ownsACafe(session.user.id)) return { state: 'HAS_CAFE' }
    return { state: 'READY', firstName: session.user.name.trim().split(/\s+/)[0] ?? '' }
  },
)

/** Live availability check of a café link while the owner types it. */
export const checkCafeSlugAvailability = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string().max(100) }))
  .handler(async ({ data }) => {
    // Logged-in only: no free tool for scraping which links exist.
    if (!(await currentSession())) return { available: false as const, message: 'Connecte-toi d’abord.' }
    return checkCafeSlug(data.slug)
  })

/** Creates the logged-in owner's café, as a draft. */
export const createMyCafe = createServerFn({ method: 'POST' })
  .validator(createCafeInput)
  .handler(async ({ data }) => {
    const session = await currentSession()
    const result = await createCafeForOwner(session?.user, data)
    // Only what the page needs: no ids leave the server.
    return result.ok ? { ok: true as const, slug: result.slug } : result
  })
