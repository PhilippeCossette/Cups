/**
 * Billing facts shared by the server (Checkout) and the dashboard (wording).
 * Pure: safe to import on client and server. The price itself lives in Stripe.
 */

/** Free days before the first payment. The card is still asked for at Checkout. */
export const TRIAL_DAYS = 30
