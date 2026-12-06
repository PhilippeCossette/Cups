/**
 * Dashboard / staff server functions.
 * Each one starts with requireStaff(): it resolves the café from the session and checks
 * the role. Nothing here accepts a café id from the browser.
 */
import { createServerFn } from '@tanstack/react-start'
import { loadPublishState, type SubscriptionSummary } from './billing'
import type { CafeStatus } from './db/schema'
import { AccessError, requireStaff, type StaffRole } from './session'

export type StaffContext =
  | {
      ok: true
      cafeName: string
      cafeSlug: string
      cafeStatus: CafeStatus
      onboarded: boolean
      /** A Subscription exists (any status): "Publier" must not be offered again. */
      hasSubscription: boolean
      /** The owner's Subscription card (null for staff, Drafts, and cafés without one). */
      subscription: SubscriptionSummary | null
      role: StaffRole
    }
  | { ok: false; reason: 'UNAUTHENTICATED' | 'FORBIDDEN' }

/**
 * Who is logged in to the dashboard, and for which café. The page uses this to decide
 * between "show the dashboard", "go to login" and "no access".
 */
export const getStaffContext = createServerFn({ method: 'GET' }).handler(
  async (): Promise<StaffContext> => {
    try {
      const access = await requireStaff(['owner', 'staff'])
      // Only owners can publish, so only they need to know about the Subscription.
      const publishState = access.role === 'owner' ? await loadPublishState(access.cafeId) : null
      // Only what the page needs: no ids leave the server.
      return {
        ok: true,
        cafeName: access.cafeName,
        cafeSlug: access.cafeSlug,
        cafeStatus: access.cafeStatus,
        onboarded: access.cafeOnboarded,
        hasSubscription: publishState?.hasSubscription ?? false,
        subscription: publishState?.subscription ?? null,
        role: access.role,
      }
    } catch (error) {
      if (error instanceof AccessError) return { ok: false, reason: error.code }
      throw error // a real bug: let Sentry see it
    }
  },
)
