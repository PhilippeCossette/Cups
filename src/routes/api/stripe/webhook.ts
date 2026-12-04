/**
 * Stripe webhook: POST /api/stripe/webhook (server route, Node runtime, no page).
 *
 * 1. Read the body EXACTLY as sent (the signature is computed over these bytes).
 * 2. Verify the Stripe signature. Bad or missing → 400 and nothing else happens.
 * 3. Hand the verified event to the billing code, which finds the café from our stored
 *    Stripe customer id and handles each event id once.
 *
 * Answers 200 for applied, duplicate and ignored events (so Stripe stops resending
 * them) and 500 when our side failed (so Stripe retries later).
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { createFileRoute } from '@tanstack/react-router'
import type Stripe from 'stripe'
import { handleStripeEvent } from '#/server/billing'
import { verifyStripeEvent } from '#/server/stripe'

export const Route = createFileRoute('/api/stripe/webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text()

        let event: Stripe.Event
        try {
          event = verifyStripeEvent(rawBody, request.headers.get('stripe-signature'))
        } catch (error) {
          // Not from Stripe (or a wrong STRIPE_WEBHOOK_SECRET): never act on it.
          console.warn('[stripe] webhook refused:', (error as Error).message)
          return Response.json({ error: 'invalid signature' }, { status: 400 })
        }

        try {
          const outcome = await handleStripeEvent(event)
          return Response.json({ received: true, outcome })
        } catch (error) {
          Sentry.captureException(error, { tags: { stripeEvent: event.type }, extra: { eventId: event.id } })
          console.error(`[stripe] ${event.type} ${event.id} failed:`, error)
          return Response.json({ error: 'handler failed' }, { status: 500 })
        }
      },
    },
  },
})
