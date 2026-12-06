/**
 * Server functions for billing (dashboard).
 *
 * 🔒 Owner only: the café and the owner's email come from the session, never from the
 * browser. Staff are refused even if they call this directly (the button is only a hint).
 */
import { createServerFn } from '@tanstack/react-start'
import { BillingError, startCheckout } from './billing'
import { AccessError, currentSession, resolveStaffAccess } from './session'
import { BillingConfigError } from './stripe'

export type StartCheckoutResult =
  | { ok: true; url: string }
  | {
      ok: false
      reason: AccessError['code'] | BillingError['code'] | 'NOT_CONFIGURED'
    }

/** "Publier mon café": returns the Stripe Checkout URL to send the owner to. */
export const startPublishCheckout = createServerFn({ method: 'POST' }).handler(
  async (): Promise<StartCheckoutResult> => {
    try {
      const session = await currentSession()
      const access = await resolveStaffAccess(
        session?.user.id,
        session?.session.activeOrganizationId,
        ['owner'],
      )
      const url = await startCheckout(access.cafeId, { email: session!.user.email })
      return { ok: true, url }
    } catch (error) {
      if (error instanceof AccessError || error instanceof BillingError) {
        return { ok: false, reason: error.code }
      }
      if (error instanceof BillingConfigError) {
        console.error(error.message) // tells YOU which env var is missing
        return { ok: false, reason: 'NOT_CONFIGURED' }
      }
      throw error // a real bug or a Stripe outage: let Sentry see it
    }
  },
)
