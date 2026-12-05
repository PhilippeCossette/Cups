/**
 * Billing: publishing a café through a Stripe Subscription (see GLOSSARY.md: Publish,
 * Subscription, Trial, Active, Suspended).
 *
 *   startCheckout(cafeId, owner)   → the Stripe Checkout URL for this café (calls Stripe)
 *   handleStripeEvent(event)       → applies one VERIFIED Stripe event to its café
 *                                    (no network: this is what the tests drive)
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
import type Stripe from 'stripe'
import { TRIAL_DAYS } from '../lib/billing.ts'
import { cafePath } from '../lib/slug.ts'
import type { CafeStatus } from './db/schema.ts'
import { forCafe, handleStripeEventOnce, TenantError, type Cafe, type CafeDb } from './db/tenant.ts'
import { appUrl, getStripe, stripePriceId } from './stripe.ts'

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

/* ───────────── The status rule (pure) ───────────── */

/** The Subscription is paid, in its Trial, or Stripe is still retrying a failed card. */
const KEEPS_CAFE_ACTIVE = new Set(['trialing', 'active', 'past_due'])

/** The Subscription has stopped (or is on hold): a published café is hidden again. */
const SUSPENDS_CAFE = new Set(['canceled', 'unpaid', 'incomplete_expired', 'paused'])

/**
 * What a café's status becomes for a Stripe subscription status (issue #6):
 *
 *   trialing, active, past_due                      → Active (past_due: Stripe retries the card)
 *   canceled, unpaid, incomplete_expired, paused    → Suspended if it was Active;
 *                                                     a Draft stays a Draft (never published)
 *   incomplete (or anything new from Stripe)        → no change
 *
 * Suspended hides the café but deletes nothing: paying again makes it Active again.
 */
export function cafeStatusForSubscription(stripeStatus: string, current: CafeStatus): CafeStatus {
  if (KEEPS_CAFE_ACTIVE.has(stripeStatus)) return 'active'
  if (SUSPENDS_CAFE.has(stripeStatus)) return current === 'active' ? 'suspended' : current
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
      // Links the subscription early. Its STATUS comes with the subscription events.
      const subscriptionId = idOf(session.subscription)
      if (subscriptionId && !cafe.stripeSubscriptionId) {
        await tx.forCafe(cafe.id).updateBilling({ stripeSubscriptionId: subscriptionId })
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

    return applySubscription(tx.forCafe(cafe.id), cafe, subscription, eventAt)
  })

  return handled.duplicate ? 'duplicate' : handled.result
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
 * Stripe statuses after which a subscription is over for good: Stripe will never charge
 * or revive it. The café may start a new one ("Publier" again).
 * (`unpaid` / `paused` are NOT here: that subscription still exists and is fixed by
 * paying it, in Stripe's billing page, not by subscribing a second time.)
 */
const ENDED_SUBSCRIPTION_STATUSES = new Set(['canceled', 'incomplete_expired'])

/**
 * Does this café have a Subscription that hasn't ended? The one place this rule lives:
 * while it's true, "Publier" is hidden and Checkout is refused (never pay twice).
 * A status not known yet (subscription linked, details on the way) counts as "has one".
 */
export function hasSubscription(
  cafe: Pick<Cafe, 'stripeSubscriptionId' | 'subscriptionStatus'>,
): boolean {
  if (cafe.stripeSubscriptionId === null) return false
  return !ENDED_SUBSCRIPTION_STATUSES.has(cafe.subscriptionStatus ?? '')
}

export type PublishState = {
  status: CafeStatus
  /** The café's public address (`/<slug>`), shown once it's Active. */
  cafeLink: string
  /** True as soon as we know of ANY Subscription for this café: Publier must disappear. */
  hasSubscription: boolean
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
  }
}

/* ───────────── Checkout ───────────── */

/**
 * Subscription statuses that mean "this café already pays (or is about to)": a new
 * Checkout would create a SECOND subscription. Ended ones (canceled, incomplete_expired)
 * and `incomplete` (a first payment that never went through) don't block a new try.
 */
const LIVE_SUBSCRIPTION_STATUSES = new Set(['trialing', 'active', 'past_due', 'unpaid', 'paused'])

/**
 * Asks STRIPE (not our database) whether this customer already has a live subscription.
 * Our database only learns about a subscription when the webhook arrives, which can be
 * late or lost: Stripe itself is the source of truth for "has this café already paid?".
 */
async function hasLiveSubscription(stripe: Stripe, customerId: string): Promise<boolean> {
  const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 20 })
  return subscriptions.data.some((s) => LIVE_SUBSCRIPTION_STATUSES.has(s.status))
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
    if (await hasLiveSubscription(stripe, customerId)) {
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
      // The free Trial is for a café's FIRST Subscription only: a café coming back after a
      // suspension pays from day one (otherwise cancel + resubscribe = free forever).
      ...(cafe.stripeSubscriptionId ? {} : { trial_period_days: TRIAL_DAYS }),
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
