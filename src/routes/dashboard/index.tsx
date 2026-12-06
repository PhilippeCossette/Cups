/**
 * Dashboard home. You only get here with a session AND a role at a café, and you only
 * ever see that café. A café that is still a draft shows its setup checklist and, for
 * its owner, the "Publier mon café" button (Stripe Checkout), unless a Subscription
 * already exists: then it says the payment is being confirmed, never "pay again".
 * Plain shadcn, never café-themed.
 */
import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
import { ArrowRight, Check, Circle, Loader2 } from 'lucide-react'
import { SubscriptionCard } from '#/components/billing/SubscriptionCard'
import { usePublish } from '#/components/billing/usePublish'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { authClient } from '#/lib/auth-client'
import { TRIAL_DAYS } from '#/lib/billing'
import { getStaffContext } from '#/server/dashboard.functions'

export const Route = createFileRoute('/dashboard/')({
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

/** The owner's setup steps. */
function setupSteps(onboarded: boolean, hasSubscription: boolean) {
  return [
    { label: 'Créer ton compte', done: true },
    { label: 'Créer ton café', done: true },
    { label: 'Configurer ton app : logo, fidélité, style, page', done: onboarded },
    { label: 'Publier ton café', done: hasSubscription },
  ]
}

function DashboardHome() {
  const context = Route.useLoaderData()
  const router = useRouter()
  const { publish, publishing, error: publishError } = usePublish()

  async function logout() {
    await authClient.signOut()
    await router.navigate({ to: '/connexion' })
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

  const isDraft = context.cafeStatus === 'draft'
  const isSuspended = context.cafeStatus === 'suspended'
  const isOwner = context.role === 'owner'
  // A Draft with a Subscription: Stripe's confirmation hasn't reached us yet. Never offer
  // to pay again. (Only for Drafts: a Suspended café's Subscription has ENDED.)
  const confirming = isDraft && context.hasSubscription

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{context.cafeName}</h1>
            <Badge variant={context.cafeStatus === 'active' ? 'default' : 'secondary'}>
              {STATUS_LABEL[context.cafeStatus]}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">{ROLE_LABEL[context.role]}</p>
        </div>
        <Button variant="outline" onClick={logout}>
          Me déconnecter
        </Button>
      </header>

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
            <CardTitle>{confirming ? 'Abonnement en confirmation' : 'Ton café est en brouillon'}</CardTitle>
            <CardDescription>
              {confirming
                ? 'On attend la confirmation de Stripe : ton café sera en ligne dès qu’elle arrive.'
                : 'Personne d’autre que toi ne le voit. Termine ces étapes, puis publie-le pour que tes clients puissent l’utiliser.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ol className="space-y-3">
              {setupSteps(context.onboarded, context.hasSubscription).map((step) => (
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

            {!confirming && (
              <div className="rounded-lg border bg-muted/40 p-4 text-sm">
                <p className="font-medium">{TRIAL_DAYS} jours d’essai gratuit</p>
                <p className="text-muted-foreground">
                  Ta carte est demandée maintenant, mais rien n’est prélevé avant la fin de
                  l’essai. Tu peux annuler en tout temps.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {confirming ? (
                <Button asChild>
                  <Link to="/dashboard/publication">
                    <Loader2 className="animate-spin" aria-hidden />
                    Suivre la mise en ligne
                  </Link>
                </Button>
              ) : (
                <Button onClick={() => publish()} disabled={!context.onboarded || publishing}>
                  {publishing && <Loader2 className="animate-spin" aria-hidden />}
                  Publier mon café
                </Button>
              )}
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
      ) : isSuspended && isOwner ? (
        // Subscription ended → subscribe again ("Réactiver", no new Trial). Subscription
        // still there but unpaid/paused → pay it in Stripe's billing page (the Subscription
        // card below), never twice.
        <Card>
          <CardHeader>
            <CardTitle>Ton café est suspendu</CardTitle>
            <CardDescription>
              {context.hasSubscription
                ? 'Un paiement de ton abonnement n’est pas passé, alors ton app n’est plus visible pour tes clients. Règle-le avec « Gérer mon abonnement » pour la remettre en ligne.'
                : 'Ton abonnement a pris fin, alors ton app n’est plus visible pour tes clients.'}{' '}
              Rien n’est perdu : tes réglages et tes membres sont conservés.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {!context.hasSubscription && (
                <Button onClick={() => publish()} disabled={publishing}>
                  {publishing && <Loader2 className="animate-spin" aria-hidden />}
                  Réactiver mon café
                </Button>
              )}
              <Button asChild variant="secondary">
                <Link to="/$slug" params={{ slug: context.cafeSlug }}>
                  Aperçu de mon app
                </Link>
              </Button>
            </div>
            {!context.hasSubscription && (
              <p className="text-xs text-muted-foreground">
                Ton abonnement reprend dès le paiement, sans nouvel essai gratuit.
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

      {/* Owners only: the server sends no summary to staff, this check is just clarity. */}
      {isOwner && context.subscription && <SubscriptionCard summary={context.subscription} />}
    </main>
  )
}
