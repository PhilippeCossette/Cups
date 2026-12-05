/**
 * Dashboard home. You only get here with a session AND a role at a café, and you only
 * ever see that café. A café that is still a draft shows its setup checklist and, for
 * its owner, the "Publier mon café" button (Stripe Checkout).
 * Plain shadcn, never café-themed.
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
import { ArrowRight, Check, Circle, Loader2, PartyPopper, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { authClient } from '#/lib/auth-client'
import { TRIAL_DAYS } from '#/lib/billing'
import { startPublishCheckout, type StartCheckoutResult } from '#/server/billing.functions'
import { getStaffContext } from '#/server/dashboard.functions'

export const Route = createFileRoute('/dashboard/')({
  // `?paiement=ok` → just back from Stripe Checkout. Only changes the WORDING: the café
  // is published by Stripe's webhook, never by this URL.
  validateSearch: (search: Record<string, unknown>): { paiement?: 'ok' } =>
    search.paiement === 'ok' ? { paiement: 'ok' } : {},
  head: () => ({ meta: [{ title: 'Tableau de bord · Cups' }] }),
  loader: async () => {
    const context = await getStaffContext()
    if (!context.ok && context.reason === 'UNAUTHENTICATED') throw redirect({ to: '/connexion' })
    return context
  },
  component: DashboardHome,
})

const ROLE_LABEL = { owner: 'Propriétaire', staff: 'Employé·e' } as const
const STATUS_LABEL = { draft: 'Brouillon', active: 'En ligne', suspended: 'Suspendu' } as const

/** Why "Publier" didn't open Checkout, in words the owner can act on. */
const PUBLISH_ERROR: Record<Extract<StartCheckoutResult, { ok: false }>['reason'], string> = {
  UNAUTHENTICATED: 'Ta session a expiré. Reconnecte-toi, puis réessaie.',
  FORBIDDEN: 'Seul·e la ou le propriétaire du café peut le publier.',
  ALREADY_ACTIVE: 'Ton café est déjà en ligne.',
  ALREADY_SUBSCRIBED:
    'Ton abonnement est déjà payé : ton café sera en ligne dès que le paiement est confirmé. Actualise dans un instant.',
  NOT_SET_UP: 'Termine d’abord la configuration de ton app.',
  NOT_CONFIGURED: 'Le paiement n’est pas encore configuré sur ce serveur.',
}

/** The owner's setup steps. */
function setupSteps(onboarded: boolean) {
  return [
    { label: 'Créer ton compte', done: true },
    { label: 'Créer ton café', done: true },
    { label: 'Configurer ton app : logo, fidélité, style, page', done: onboarded },
    { label: 'Publier ton café', done: false },
  ]
}

function DashboardHome() {
  const context = Route.useLoaderData()
  const { paiement } = Route.useSearch()
  const router = useRouter()
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  async function logout() {
    await authClient.signOut()
    await router.navigate({ to: '/connexion' })
  }

  async function publish() {
    setPublishing(true)
    setPublishError(null)
    try {
      const result = await startPublishCheckout()
      if (result.ok) {
        // Leaves our site for Stripe's secure page. `publishing` stays on until it loads.
        window.location.assign(result.url)
        return
      }
      setPublishError(PUBLISH_ERROR[result.reason])
    } catch (err) {
      Sentry.captureException(err)
      setPublishError('Impossible d’ouvrir le paiement pour l’instant. Réessaie dans un moment.')
    }
    setPublishing(false)
  }

  if (!context.ok) {
    return (
      <main className="grid min-h-dvh place-items-center bg-muted/40 p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Aucun café</CardTitle>
            <CardDescription>Ce compte n’est relié à aucun café pour l’instant.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button asChild className="w-full">
              <Link to="/creer">Créer mon café</Link>
            </Button>
            <Button variant="outline" className="w-full" onClick={logout}>
              Me déconnecter
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  const isDraft = context.cafeStatus !== 'active'
  const isOwner = context.role === 'owner'
  const justPaid = paiement === 'ok' && isOwner

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{context.cafeName}</h1>
            <Badge variant={isDraft ? 'secondary' : 'default'}>{STATUS_LABEL[context.cafeStatus]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{ROLE_LABEL[context.role]}</p>
        </div>
        <Button variant="outline" onClick={logout}>
          Me déconnecter
        </Button>
      </header>

      {/* Back from Checkout. The full "on finalise…" page with live updates is ticket #5. */}
      {justPaid && (
        <Card className="border-foreground/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {isDraft ? (
                <>
                  <Loader2 className="size-5 animate-spin" aria-hidden />
                  On finalise ton abonnement…
                </>
              ) : (
                <>
                  <PartyPopper className="size-5" aria-hidden />
                  Ton café est en ligne!
                </>
              )}
            </CardTitle>
            <CardDescription>
              {isDraft
                ? 'Paiement reçu. Ton café sera en ligne dans quelques secondes.'
                : `Ton essai gratuit de ${TRIAL_DAYS} jours a commencé. Partage ton lien à tes clients.`}
            </CardDescription>
          </CardHeader>
          {isDraft && (
            <CardContent>
              <Button variant="outline" onClick={() => router.invalidate()}>
                <RefreshCw aria-hidden />
                Actualiser
              </Button>
            </CardContent>
          )}
        </Card>
      )}

      {isOwner && !context.onboarded && (
        <Card className="border-foreground/20">
          <CardHeader>
            <CardTitle>Configure ton app</CardTitle>
            <CardDescription>
              Logo, programme de fidélité, couleurs et page : environ 5 minutes, avec un aperçu en
              direct.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/dashboard/bienvenue">
                Continuer la configuration
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {isDraft && isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>Votre café est en brouillon</CardTitle>
            <CardDescription>
              Personne d’autre que toi ne le voit. Termine ces étapes, puis publie-le pour que tes
              clients puissent l’utiliser.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ol className="space-y-3">
              {setupSteps(context.onboarded).map((step) => (
                <li key={step.label} className="flex items-center gap-3 text-sm">
                  {step.done ? (
                    <Check className="size-4 text-green-600" aria-hidden />
                  ) : (
                    <Circle className="size-4 text-muted-foreground" aria-hidden />
                  )}
                  <span className={step.done ? 'text-muted-foreground line-through' : ''}>
                    {step.label}
                  </span>
                </li>
              ))}
            </ol>

            <div className="rounded-lg border bg-muted/40 p-4 text-sm">
              <p className="font-medium">{TRIAL_DAYS} jours d’essai gratuit</p>
              <p className="text-muted-foreground">
                Ta carte est demandée maintenant, mais rien n’est prélevé avant la fin de l’essai.
                Tu peux annuler en tout temps.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button onClick={publish} disabled={!context.onboarded || publishing}>
                {publishing && <Loader2 className="animate-spin" aria-hidden />}
                Publier mon café
              </Button>
              <Button asChild variant="secondary">
                <Link to="/$slug" params={{ slug: context.cafeSlug }}>
                  Aperçu de mon app
                </Link>
              </Button>
              {context.onboarded && (
                <Button asChild variant="outline">
                  <Link to="/dashboard/bienvenue">Modifier la configuration</Link>
                </Button>
              )}
            </div>
            {!context.onboarded && (
              <p className="text-xs text-muted-foreground">
                Termine la configuration de ton app pour pouvoir la publier.
              </p>
            )}
            <p className="min-h-4 text-sm text-destructive" role="alert">
              {publishError}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Bientôt ici</CardTitle>
            <CardDescription>Membres, nouvelles et statistiques arrivent bientôt.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link to="/$slug" params={{ slug: context.cafeSlug }}>
                Voir l’app client
              </Link>
            </Button>
            {isOwner && context.onboarded && (
              <Button asChild variant="outline">
                <Link to="/dashboard/bienvenue">Modifier la configuration</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </main>
  )
}
