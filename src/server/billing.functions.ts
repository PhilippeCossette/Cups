/**
 * Server functions for billing (dashboard).
 *
 * 🔒 Owner only: the café and the owner's email come from the session, never from the
 * browser. Staff are refused even if they call this directly (the button is only a hint).
 */
import { createServerFn } from '@tanstack/react-start'
import {
  BillingError,
  loadPublishState,
  openBillingPortal,
  PortalError,
  startCheckout,
  type PublishState,
} from './billing'
import { AccessError, currentSession, requireStaff, resolveStaffAccess } from './session'
import { BillingConfigError } from './stripe'

export type StartCheckoutResult =
  | { ok: true; url: string }
  | {
      ok: false
      reason: AccessError['code'] | BillingError['code'] | 'NOT_CONFIGURED'
    }

export type BillingPortalResult =
  | { ok: true; url: string }
  | { ok: false; reason: AccessError['code'] | PortalError['code'] | 'NOT_CONFIGURED' }

export type PublishStateResult =
  | { ok: true; state: PublishState }
  | { ok: false; reason: AccessError['code'] }

/**
 * Where the owner's café stands with publishing. Read-only: the page after Checkout asks
 * this every few seconds until the webhook has made the café Active.
 */
export const getPublishState = createServerFn({ method: 'GET' }).handler(
  async (): Promise<PublishStateResult> => {
    try {
      const { cafeId } = await requireStaff(['owner'])
      return { ok: true, state: await loadPublishState(cafeId) }
    } catch (error) {
      if (error instanceof AccessError) return { ok: false, reason: error.code }
      throw error
    }
  },
)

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

/** "Gérer mon abonnement": returns the Stripe billing page URL to send the owner to. */
export const startBillingPortal = createServerFn({ method: 'POST' }).handler(
  async (): Promise<BillingPortalResult> => {
    try {
      const session = await currentSession()
      // The café and the Owner check are resolved inside, from the session only.
      const url = await openBillingPortal(session?.user.id, session?.session.activeOrganizationId)
      return { ok: true, url }
    } catch (error) {
      if (error instanceof AccessError || error instanceof PortalError) {
        return { ok: false, reason: error.code }
      }
      if (error instanceof BillingConfigError) {
        console.error(error.message) // tells YOU what to set up
        return { ok: false, reason: 'NOT_CONFIGURED' }
      }
      throw error // a real bug or a Stripe outage: let Sentry see it
    }
  },
)
