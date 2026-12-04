/**
 * Dashboard home (placeholder). Proves the access rules work: you only get here with a
 * session AND a role at a café, and you only ever see that café.
 * The real tools (branding, programs, members) come next. Plain shadcn, never themed.
 */
import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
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

function DashboardHome() {
  const context = Route.useLoaderData()
  const router = useRouter()

  async function logout() {
    await authClient.signOut()
    await router.navigate({ to: '/connexion' })
  }

  if (!context.ok) {
    return (
      <main className="grid min-h-dvh place-items-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Aucun accès</CardTitle>
            <CardDescription>Ce compte n’est relié à aucun café.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" className="w-full" onClick={logout}>
              Me déconnecter
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{context.cafeName}</h1>
          <p className="text-sm text-muted-foreground">{ROLE_LABEL[context.role]}</p>
        </div>
        <Button variant="outline" onClick={logout}>
          Me déconnecter
        </Button>
      </header>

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
    </main>
  )
}
