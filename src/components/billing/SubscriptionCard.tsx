/**
 * The owner's Subscription card on the dashboard (#7): where they stand ("Essai gratuit
 * jusqu'au…", "Actif", "Problème de paiement", "Suspendu") and a "Gérer mon abonnement"
 * button that opens Stripe's billing page (card, invoices, cancel), which brings them
 * back to the dashboard.
 *
 * Renders from what the server stored (no Stripe call to show it). The button only asks
 * the server for the portal URL: the server decides who may open it (owner only).
 * Plain shadcn, never café-themed.
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { CreditCard, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import type { SubscriptionSummary } from '#/server/billing'
import { startBillingPortal, type BillingPortalResult } from '#/server/billing.functions'

type Reason = Extract<BillingPortalResult, { ok: false }>['reason']

/** Why the billing page didn't open, in words the owner can act on. */
const PORTAL_ERROR: Record<Reason, string> = {
  UNAUTHENTICATED: 'Ta session a expiré. Reconnecte-toi, puis réessaie.',
  FORBIDDEN: 'Seul·e la ou le propriétaire du café peut gérer l’abonnement.',
  NO_SUBSCRIPTION: 'Ton café n’a pas encore d’abonnement.',
  NOT_CONFIGURED: 'La gestion de l’abonnement n’est pas encore configurée sur ce serveur.',
  // Can't happen here (they come from Checkout), but the type asks for every code.
  ALREADY_ACTIVE: 'Ton café est déjà en ligne.',
  ALREADY_SUBSCRIBED: 'Ton café a déjà un abonnement.',
  NOT_SET_UP: 'Termine d’abord la configuration de ton app.',
}

/**
 * A fixed time zone so the server and the browser print the same day (a trial ending at
 * 23:00 UTC is still "that day" in Québec). Our cafés are in Québec for now.
 */
const dateFormat = new Intl.DateTimeFormat('fr-CA', { dateStyle: 'long', timeZone: 'America/Toronto' })

function wording(summary: SubscriptionSummary) {
  switch (summary.state) {
    case 'trial':
      return {
        label: 'Essai gratuit',
        badge: 'secondary' as const,
        text: summary.trialEndsAt
          ? `Essai gratuit jusqu’au ${dateFormat.format(new Date(summary.trialEndsAt))}. Ton abonnement commence ensuite, avec la carte que tu as donnée.`
          : 'Tu es dans ton essai gratuit. Ton abonnement commence ensuite, avec la carte que tu as donnée.',
      }
    case 'active':
      return { label: 'Actif', badge: 'default' as const, text: 'Ton abonnement est actif.' }
    case 'payment-problem':
      return {
        label: 'Problème de paiement',
        badge: 'destructive' as const,
        text: 'Ton dernier paiement n’est pas passé. Stripe réessaie : mets ta carte à jour pour éviter que ton café soit suspendu.',
      }
    case 'suspended':
      return {
        label: 'Suspendu',
        badge: 'secondary' as const,
        text: 'Ton abonnement n’est plus actif. Tu peux voir tes factures et ta carte ici.',
      }
  }
}

export function SubscriptionCard({ summary }: { summary: SubscriptionSummary }) {
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { label, badge, text } = wording(summary)

  async function openPortal() {
    setOpening(true)
    setError(null)
    try {
      const result = await startBillingPortal()
      if (result.ok) {
        // Leaves our site for Stripe's page: keep the spinner on until it loads.
        window.location.assign(result.url)
        return
      }
      setError(PORTAL_ERROR[result.reason])
    } catch (err) {
      Sentry.captureException(err)
      setError('Impossible d’ouvrir la gestion de l’abonnement pour l’instant. Réessaie dans un moment.')
    }
    setOpening(false)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle>Abonnement</CardTitle>
          <Badge variant={badge}>{label}</Badge>
        </div>
        <CardDescription>{text}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button
          variant={summary.state === 'payment-problem' ? 'default' : 'outline'}
          onClick={openPortal}
          disabled={opening}
        >
          {opening ? <Loader2 className="animate-spin" aria-hidden /> : <CreditCard aria-hidden />}
          Gérer mon abonnement
        </Button>
        <p className="min-h-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      </CardContent>
    </Card>
  )
}
