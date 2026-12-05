/**
 * "Publier mon café", shared by the dashboard and the setup wizard: asks the server for a
 * Stripe Checkout URL and sends the owner there. The server decides everything (owner
 * only, café from the session, never twice); this hook only turns its answer into words.
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { useState } from 'react'
import { startPublishCheckout, type StartCheckoutResult } from '#/server/billing.functions'

type Reason = Extract<StartCheckoutResult, { ok: false }>['reason']

/** Why "Publier" didn't open Checkout, in words the owner can act on. */
export const PUBLISH_ERROR: Record<Reason, string> = {
  UNAUTHENTICATED: 'Ta session a expiré. Reconnecte-toi, puis réessaie.',
  FORBIDDEN: 'Seul·e la ou le propriétaire du café peut le publier.',
  ALREADY_ACTIVE: 'Ton café est déjà en ligne.',
  ALREADY_SUBSCRIBED:
    'Ton abonnement est déjà payé : ton café sera en ligne dès que le paiement est confirmé.',
  NOT_SET_UP: 'Termine d’abord la configuration de ton app.',
  NO_SUBSCRIPTION: 'Ton café n’a pas encore d’abonnement.',
  NOT_CONFIGURED: 'Le paiement n’est pas encore configuré sur ce serveur.',
}

export function usePublish() {
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /**
   * `before` runs first (the wizard saves and checks its last step). If it returns false,
   * nothing else happens: it has already shown its own message.
   */
  async function publish(before?: () => Promise<boolean>) {
    setPublishing(true)
    setError(null)
    try {
      if (before && !(await before())) {
        setPublishing(false)
        return
      }
      const result = await startPublishCheckout()
      if (result.ok) {
        // Leaves our site for Stripe's page: keep the spinner on until it loads.
        window.location.assign(result.url)
        return
      }
      setError(PUBLISH_ERROR[result.reason])
    } catch (err) {
      Sentry.captureException(err)
      setError('Impossible d’ouvrir le paiement pour l’instant. Réessaie dans un moment.')
    }
    setPublishing(false)
  }

  return { publish, publishing, error }
}
