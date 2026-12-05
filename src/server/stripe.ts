/**
 * The Stripe client and its settings (server only).
 *
 * Keys come from the environment. Test mode and live mode use the SAME code: only the
 * keys change (sk_test_... → sk_live_...). A missing setting fails loudly the moment
 * billing is used, with the name of the variable to set: never a silent "free" publish.
 *
 * The webhook logic itself (src/server/billing.ts) never calls Stripe, so the tests
 * don't need keys or network.
 */
import Stripe from 'stripe'

export class BillingConfigError extends Error {
  override name = 'BillingConfigError'
}

function required(name: 'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET' | 'STRIPE_PRICE_ID' | 'BETTER_AUTH_URL') {
  const value = process.env[name]?.trim()
  if (!value) throw new BillingConfigError(`${name} is not set: see .env.example (Stripe section).`)
  return value
}

/**
 * The monthly plan's price id in Stripe (`price_...`). Checked here because a product id
 * (`prod_...`, an easy copy mistake) would only fail later, inside Stripe, with a vague error.
 */
export function stripePriceId() {
  const id = required('STRIPE_PRICE_ID')
  if (!id.startsWith('price_')) {
    throw new BillingConfigError(
      `STRIPE_PRICE_ID must be a PRICE id (price_...), got "${id.slice(0, 5)}...". ` +
        'In Stripe: Product catalog → your product → Pricing → copy the price id.',
    )
  }
  return id
}

/** The app's public address, for Checkout's return links (no trailing slash). */
export const appUrl = () => required('BETTER_AUTH_URL').replace(/\/+$/, '')

let client: Stripe | null = null

/** One shared client. Uses the API version pinned by the installed SDK. */
export function getStripe(): Stripe {
  client ??= new Stripe(required('STRIPE_SECRET_KEY'))
  return client
}

/**
 * Checks that a webhook request really comes from Stripe (signature header + our signing
 * secret) and returns the event. Throws if the signature is missing or wrong: the caller
 * must answer 400 and do nothing else. `rawBody` must be the body EXACTLY as received.
 */
export function verifyStripeEvent(rawBody: string, signature: string | null): Stripe.Event {
  if (!signature) throw new Error('Missing Stripe-Signature header')
  return getStripe().webhooks.constructEvent(rawBody, signature, required('STRIPE_WEBHOOK_SECRET'))
}
