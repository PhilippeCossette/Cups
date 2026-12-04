/**
 * Dashboard home. You only get here with a session AND a role at a café, and you only
 * ever see that café. A café that is still a draft shows its setup checklist.
 * Plain shadcn, never café-themed.
 */
import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
import { Check, Circle } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { authClient } from '#/lib/auth-client'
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

/** The owner's setup steps. `done` steps are checked; the others arrive in steps B and C. */
const SETUP_STEPS = [
  { label: 'Créer ton compte', done: true },
  { label: 'Créer ton café', done: true },
  { label: 'Ton image de marque : logo, couleurs, polices', done: false },
  { label: 'Ton programme de fidélité', done: false },
  { label: 'Publier ton café', done: false },
]

function DashboardHome() {
  const context = Route.useLoaderData()
  const router = useRouter()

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

  const isDraft = context.cafeStatus !== 'active'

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

      {isDraft && context.role === 'owner' ? (
        <Card>
          <CardHeader>
            <CardTitle>Prépare ton café</CardTitle>
            <CardDescription>
              Ton café est en brouillon : personne d’autre que toi ne le voit. Termine ces étapes,
              puis publie-le.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ol className="space-y-3">
              {SETUP_STEPS.map((step) => (
                <li key={step.label} className="flex items-center gap-3 text-sm">
                  {step.done ? (
                    <Check className="size-4 text-green-600" aria-hidden />
                  ) : (
                    <Circle className="size-4 text-muted-foreground" aria-hidden />
                  )}
                  <span className={step.done ? 'text-muted-foreground line-through' : ''}>
                    {step.label}
                  </span>
                  {!step.done && (
                    <Badge variant="outline" className="ml-auto">
                      Bientôt
                    </Badge>
                  )}
                </li>
              ))}
            </ol>
            <Button asChild variant="secondary">
              <Link to="/c/$slug" params={{ slug: context.cafeSlug }}>
                Aperçu de mon app
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Bientôt ici</CardTitle>
            <CardDescription>
              Image de marque, programmes de fidélité et membres arrivent à la prochaine étape.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="secondary">
              <Link to="/c/$slug" params={{ slug: context.cafeSlug }}>
                Voir l’app client
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </main>
  )
}
