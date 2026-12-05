/**
 * Billing: publishing a café through a Stripe Subscription (see GLOSSARY.md: Publish,
 * Subscription, Trial, Active, Suspended).
 *
 *   startCheckout(cafeId, owner)   → the Stripe Checkout URL for this café (calls Stripe)
 *   handleStripeEvent(event)       → applies one VERIFIED Stripe event to its café
 *                                    (no network: this is what the tests drive)
 *   openBillingPortal(user, org)   → Stripe's billing page for the owner's café (calls Stripe)
 *
 * 🔒 Rules:
 * - A café's status changes ONLY here, from a verified Stripe event. The "success" page
 *   after Checkout never publishes anything (anyone can type that URL).
 * - The café is found from the Stripe customer id WE stored when it started Checkout,
 *   never from anything else in the event. The café id we put in Stripe metadata is only
 *   a cross-check: a mismatch is refused.
 * - Every event is handled once (handleStripeEventOnce), and an event older than the
 *   last one applied to that café can't undo newer state.
 */
import Stripe from 'stripe'
import { TRIAL_DAYS } from '../lib/billing.ts'
import { cafePath } from '../lib/slug.ts'
import type { CafeStatus } from './db/schema.ts'
import { forCafe, handleStripeEventOnce, TenantError, type Cafe, type CafeDb } from './db/tenant.ts'
import { resolveStaffAccess } from './session.ts'
import { appUrl, BillingConfigError, getStripe, stripePriceId } from './stripe.ts'

export { TRIAL_DAYS }

export class BillingError extends Error {
  override name = 'BillingError'
  constructor(
    /**
     * ALREADY_ACTIVE → nothing to publish.
     * ALREADY_SUBSCRIBED → Stripe already has a live subscription for this café (e.g. paid,
     *   but the webhook hasn't arrived yet): paying again would charge twice.
     * NOT_SET_UP → finish the setup wizard first.
     */
    readonly code: 'ALREADY_ACTIVE' | 'ALREADY_SUBSCRIBED' | 'NOT_SET_UP',
    message: string,
  ) {
    super(message)
  }
}

/** "Gérer mon abonnement" refused: this café has no Subscription, so nothing to manage. */
export class PortalError extends Error {
  override name = 'PortalError'
  readonly code = 'NO_SUBSCRIPTION'
}

/* ───────────── The status rule (pure) ───────────── */

/**
 * What a Stripe subscription status MEANS for us. Every billing rule below is derived from
 * this one table, so a new Stripe status is added in one place.
 *
 *   paying   → in its Trial, paid, or Stripe retrying a failed card (past_due)
 *   on-hold  → still exists but not paid (unpaid) or paused: fixed by paying it, not by
 *              subscribing a second time
 *   ended    → over for good: Stripe will never charge or revive it
 *   pending  → a first payment in progress (incomplete)
 */
type SubscriptionStage = 'paying' | 'on-hold' | 'ended' | 'pending'

const SUBSCRIPTION_STAGE: Record<Stripe.Subscription.Status, SubscriptionStage> = {
  trialing: 'paying',
  active: 'paying',
  past_due: 'paying',
  unpaid: 'on-hold',
  paused: 'on-hold',
  canceled: 'ended',
  incomplete_expired: 'ended',
  incomplete: 'pending',
}

/** A status Stripe adds one day and we don't know yet counts as `pending`: no change. */
function stageOf(stripeStatus: string | null | undefined): SubscriptionStage {
  return SUBSCRIPTION_STAGE[stripeStatus as Stripe.Subscription.Status] ?? 'pending'
}

/**
 * What a café's status becomes for a Stripe subscription status (issue #6):
 *
 *   paying (trialing, active, past_due)               → Active
 *   on-hold / ended (unpaid, paused, canceled, ...)   → Suspended if it was Active;
 *                                                       a Draft stays a Draft (never published)
 *   pending (incomplete, or unknown)                  → no change
 *
 * Suspended hides the café but deletes nothing: paying again makes it Active again.
 */
export function cafeStatusForSubscription(stripeStatus: string, current: CafeStatus): CafeStatus {
  const stage = stageOf(stripeStatus)
  if (stage === 'paying') return 'active'
  if (stage === 'on-hold' || stage === 'ended') return current === 'active' ? 'suspended' : current
  return current
}

/* ───────────── Webhook events ───────────── */

export type StripeEventOutcome =
  /** The café was updated. */
  | 'applied'
  /** This event id was already handled: nothing done. */
  | 'duplicate'
  /** An event type we don't use: acknowledged, nothing done. */
  | 'ignored'
  /** Older than the last event applied to this café: recorded, state unchanged. */
  | 'stale'
  /** No café has this Stripe customer: recorded, nothing changed. */
  | 'unknown-customer'
  /** About an old subscription the café no longer uses: recorded, nothing changed. */
  | 'not-current'
  /** The café id in the metadata doesn't match the customer's café: refused. */
  | 'mismatch'

/** Stripe fields can be an id or the expanded object: we only want the id. */
function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null
  return typeof value === 'string' ? value : value.id
}

/** End of the Trial while trialing, else the end of the current paid period. */
function periodEnd(subscription: Stripe.Subscription): Date | null {
  if (subscription.status === 'trialing' && subscription.trial_end) {
    return new Date(subscription.trial_end * 1000)
  }
  // In this Stripe API version, billing periods live on the subscription's items.
  const ends = subscription.items?.data?.map((item) => item.current_period_end) ?? []
  return ends.length > 0 ? new Date(Math.max(...ends) * 1000) : null
}

/** Our café id, as we wrote it in the Stripe metadata (only a cross-check). */
function metadataCafeId(metadata: Stripe.Metadata | null | undefined): string | null {
  return metadata?.cafeId ?? null
}

/**
 * Applies one Stripe event to its café. `event` MUST already be verified
 * (verifyStripeEvent in the webhook route); this function never calls Stripe.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<StripeEventOutcome> {
  if (
    event.type !== 'checkout.session.completed' &&
    event.type !== 'customer.subscription.created' &&
    event.type !== 'customer.subscription.updated' &&
    event.type !== 'customer.subscription.deleted'
  ) {
    return 'ignored'
  }

  const handled = await handleStripeEventOnce(event, async (tx): Promise<StripeEventOutcome> => {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object
      if (session.mode !== 'subscription') return 'ignored'
      const cafe = await tx.findCafeByStripeCustomerId(idOf(session.customer) ?? '')
      if (!cafe) return logUnknownCustomer(event)
      if (session.client_reference_id && session.client_reference_id !== cafe.id) {
        return logMismatch(event, cafe)
      }
      // Links the new subscription right away (its STATUS comes with the subscription
      // events), replacing an ENDED one: a café coming back must not see "Réactiver" again
      // while it waits. Status unknown (null) counts as an open Subscription.
      const subscriptionId = idOf(session.subscription)
      if (subscriptionId && !hasSubscription(cafe)) {
        await tx
          .forCafe(cafe.id)
          .updateBilling({ stripeSubscriptionId: subscriptionId, subscriptionStatus: null })
      }
      return 'applied'
    }

    // customer.subscription.created / .updated / .deleted
    const subscription = event.data.object
    const cafe = await tx.findCafeByStripeCustomerId(idOf(subscription.customer) ?? '')
    if (!cafe) return logUnknownCustomer(event)
    const claimed = metadataCafeId(subscription.metadata)
    if (claimed && claimed !== cafe.id) return logMismatch(event, cafe)

    const eventAt = new Date(event.created * 1000)
    if (cafe.subscriptionEventAt && eventAt < cafe.subscriptionEventAt) return 'stale'
    if (!isAboutCurrentSubscription(cafe, subscription)) return 'not-current'

    return applySubscription(tx.forCafe(cafe.id), cafe, subscription, eventAt)
  })

  return handled.duplicate ? 'duplicate' : handled.result
}

/**
 * Is this event about the café's CURRENT Subscription? A café has one at a time, but an old
 * one keeps existing in Stripe after the café subscribes again. Its late events must never
 * take the café back (e.g. suspend a café that is paying for its new one). Accepted:
 * - the café has no subscription yet, or this IS its subscription;
 * - the café's subscription has ended and this one hasn't: the café is coming back.
 */
function isAboutCurrentSubscription(cafe: Cafe, subscription: Stripe.Subscription): boolean {
  if (!cafe.stripeSubscriptionId || cafe.stripeSubscriptionId === subscription.id) return true
  return !hasSubscription(cafe) && stageOf(subscription.status) !== 'ended'
}

async function applySubscription(
  cafeDb: CafeDb,
  cafe: Cafe,
  subscription: Stripe.Subscription,
  eventAt: Date,
): Promise<StripeEventOutcome> {
  await cafeDb.updateBilling({
    status: cafeStatusForSubscription(subscription.status, cafe.status),
    stripeSubscriptionId: subscription.id,
    subscriptionStatus: subscription.status,
    subscriptionPeriodEnd: periodEnd(subscription),
    subscriptionEventAt: eventAt,
  })
  return 'applied'
}

function logUnknownCustomer(event: Stripe.Event): StripeEventOutcome {
  // Not an error: e.g. a customer created by hand in the Stripe dashboard.
  console.warn(`[stripe] ${event.type} ${event.id}: no café for this customer, ignored`)
  return 'unknown-customer'
}

function logMismatch(event: Stripe.Event, cafe: Cafe): StripeEventOutcome {
  // Should never happen: someone edited metadata in Stripe, or a bug. Loud, not silent.
  console.error(`[stripe] ${event.type} ${event.id}: café id mismatch for café ${cafe.id}, refused`)
  return 'mismatch'
}

/* ───────────── Reading (dashboard, return page, wizard) ───────────── */

/**
 * Does this café have a Subscription that hasn't ended (paying, on hold, or a payment in
 * progress)? The one place this rule lives: while it's true, "Publier" is hidden and
 * Checkout is refused (never pay twice). An ended one lets the café subscribe again.
 * A status not known yet (subscription just linked, details on the way) counts as open.
 */
export function hasSubscription(
  cafe: Pick<Cafe, 'stripeSubscriptionId' | 'subscriptionStatus'>,
): boolean {
  if (cafe.stripeSubscriptionId === null) return false
  if (cafe.subscriptionStatus === null) return true
  return stageOf(cafe.subscriptionStatus) !== 'ended'
}

/**
 * Does this café get the free Trial? Only a café that was never published (a Draft): a
 * café coming back after a suspension pays from day one (otherwise cancel + subscribe
 * again = free forever). A Draft whose first payment never went through still gets it.
 */
export function isEligibleForTrial(cafe: Pick<Cafe, 'status'>): boolean {
  return cafe.status === 'draft'
}

/**
 * What the owner's Subscription card says (#7). Read from what the webhook stored on the
 * café: rendering the dashboard never calls Stripe.
 *   trial            → "Essai gratuit jusqu'au <trialEndsAt>"
 *   active           → "Actif"
 *   payment-problem  → "Problème de paiement" (past_due: Stripe is retrying the card)
 *   suspended        → "Suspendu"
 */
export type SubscriptionSummary = {
  state: 'trial' | 'active' | 'payment-problem' | 'suspended'
  /** ISO date, only for a Trial (and null if Stripe didn't send one). */
  trialEndsAt: string | null
}

/**
 * The card for an Active or Suspended café that has a Subscription. A Draft
 * gets none: its own card already says "en brouillon" / "en confirmation".
 */
export function subscriptionSummary(cafe: Cafe): SubscriptionSummary | null {
  if (!cafe.stripeSubscriptionId || cafe.status === 'draft') return null
  if (cafe.status === 'suspended') return { state: 'suspended', trialEndsAt: null }
  if (cafe.subscriptionStatus === 'trialing') {
    return { state: 'trial', trialEndsAt: cafe.subscriptionPeriodEnd?.toISOString() ?? null }
  }
  if (cafe.subscriptionStatus === 'past_due') return { state: 'payment-problem', trialEndsAt: null }
  return { state: 'active', trialEndsAt: null }
}

export type PublishState = {
  status: CafeStatus
  /** The café's public address (`/<slug>`), shown once it's Active. */
  cafeLink: string
  /** True as soon as we know of ANY Subscription for this café: Publier must disappear. */
  hasSubscription: boolean
  /** The Subscription card, or null when there is none to show. */
  subscription: SubscriptionSummary | null
}

/**
 * Where this café stands with publishing. READ-ONLY: the return page after Checkout polls
 * this; it must never publish anything itself (only the verified webhook does).
 */
export async function loadPublishState(cafeId: string): Promise<PublishState> {
  const cafe = await forCafe(cafeId).getCafe()
  if (!cafe) throw new TenantError(`No café ${cafeId}`)
  return {
    status: cafe.status,
    cafeLink: cafePath(cafe.slug),
    hasSubscription: hasSubscription(cafe),
    subscription: subscriptionSummary(cafe),
  }
}

/* ───────────── Checkout ───────────── */

/**
 * Asks STRIPE (not our database) whether this customer has a subscription that hasn't
 * ended: the same rule as hasSubscription(). Our database only learns about a
 * subscription when the webhook arrives, which can be late or lost: Stripe itself is the
 * source of truth for "would a new Checkout charge this café twice?".
 */
async function hasOpenStripeSubscription(stripe: Stripe, customerId: string): Promise<boolean> {
  const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 20 })
  return subscriptions.data.some((s) => stageOf(s.status) !== 'ended')
}

/**
 * Closes every Checkout page still open for this customer (another tab, an older click),
 * so only the newest one can be paid: two tabs can't both create a subscription.
 */
async function expireOpenCheckouts(stripe: Stripe, customerId: string): Promise<void> {
  const open = await stripe.checkout.sessions.list({ customer: customerId, status: 'open', limit: 20 })
  await Promise.all(open.data.map((s) => stripe.checkout.sessions.expire(s.id)))
}

/**
 * Starts publishing: returns the Stripe Checkout URL for this café's Subscription
 * (30-day Trial, card required, taxes calculated by Stripe).
 * `cafeId` and the owner's email come from the server session (billing.functions.ts).
 * Creates the café's Stripe customer the first time, then always reuses it.
 */
export async function startCheckout(cafeId: string, owner: { email: string }): Promise<string> {
  const cafeDb = forCafe(cafeId)
  const cafe = await cafeDb.getCafe()
  if (!cafe) throw new TenantError(`No café ${cafeId}`)
  if (cafe.status === 'active') throw new BillingError('ALREADY_ACTIVE', 'This café is already published')
  if (!cafe.onboardedAt) throw new BillingError('NOT_SET_UP', 'Finish the setup before publishing')
  // 🔒 Never pay twice (1/2): we already know of a Subscription for this café, whatever its
  // status. Checked first, without calling Stripe. (2/2, below, asks Stripe itself.)
  if (hasSubscription(cafe)) {
    throw new BillingError('ALREADY_SUBSCRIBED', 'This café already has a Subscription')
  }

  // Read every setting BEFORE touching Stripe: a bad config must not leave half-done work.
  const priceId = stripePriceId()
  const base = appUrl()
  const stripe = getStripe()
  let customerId = cafe.stripeCustomerId
  if (!customerId) {
    const customer = await stripe.customers.create(
      { email: owner.email, name: cafe.name, metadata: { cafeId: cafe.id }, preferred_locales: ['fr-CA'] },
      // Two clicks at once still create ONE customer (Stripe replays the first answer).
      { idempotencyKey: `cafe-customer-${cafe.id}` },
    )
    customerId = customer.id
    await cafeDb.updateBilling({ stripeCustomerId: customerId })
  } else {
    // 🔒 Never charge twice: refuse if Stripe already has a live subscription for this café.
    if (await hasOpenStripeSubscription(stripe, customerId)) {
      throw new BillingError('ALREADY_SUBSCRIBED', 'This café already has a live subscription in Stripe')
    }
    await expireOpenCheckouts(stripe, customerId)
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    client_reference_id: cafe.id,
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: {
      ...(isEligibleForTrial(cafe) ? { trial_period_days: TRIAL_DAYS } : {}),
      metadata: { cafeId: cafe.id },
    },
    // Ask for the card now, even during the Trial: it turns into a paid plan by itself.
    payment_method_collection: 'always',
    // GST/QST: Stripe Tax computes them from the billing address.
    automatic_tax: { enabled: true },
    billing_address_collection: 'required',
    customer_update: { address: 'auto', name: 'auto' },
    locale: 'fr-CA',
    // Only shows progress: the café is published by the webhook, never by this page.
    success_url: `${base}/dashboard/publication`,
    cancel_url: `${base}/dashboard`,
  })
  if (!session.url) throw new Error('Stripe returned a Checkout session without a URL')
  return session.url
}

/* ───────────── Billing portal ───────────── */

/**
 * "Gérer mon abonnement": returns the URL of Stripe's billing page (change card, invoices,
 * cancel) for the owner's café, which brings them back to the dashboard.
 *
 * 🔒 Takes the SESSION's user and active organization (billing.functions.ts reads them),
 * never a café id: the café and the Owner role are resolved here, so staff and other
 * cafés' owners are refused before anything reaches Stripe.
 */
export async function openBillingPortal(
  userId: string | null | undefined,
  activeOrganizationId: string | null | undefined,
): Promise<string> {
  const { cafeId } = await resolveStaffAccess(userId, activeOrganizationId, ['owner'])
  const cafe = await forCafe(cafeId).getCafe()
  if (!cafe) throw new TenantError(`No café ${cafeId}`)
  // A Draft gets its Stripe customer when it STARTS Checkout, before paying: only a café
  // that actually has a Subscription has anything to manage.
  if (!cafe.stripeCustomerId || !cafe.stripeSubscriptionId) {
    throw new PortalError('This café has no Subscription')
  }

  const base = appUrl()
  try {
    const session = await getStripe().billingPortal.sessions.create({
      customer: cafe.stripeCustomerId,
      return_url: `${base}/dashboard`,
      locale: 'fr-CA',
    })
    return session.url
  } catch (error) {
    // Stripe refuses until the portal's settings are saved once in its dashboard: that's
    // setup to do, not a bug, so say exactly where.
    if (error instanceof Stripe.errors.StripeInvalidRequestError && /configuration/i.test(error.message)) {
      throw new BillingConfigError(
        'Stripe billing portal not set up: in the Stripe dashboard (test or live mode, as your ' +
          'keys), open Settings → Billing → Customer portal and click Save once.',
      )
    }
    throw error
  }
}
