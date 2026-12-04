/** Home: placeholder until the marketing page exists. Plain shadcn. */
import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from '#/components/ui/button'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 p-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Cups</h1>
        <p className="mt-2 text-muted-foreground">
          Ton app de fidélité, à tes couleurs, prête en une journée.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/inscription">Créer mon café</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/connexion">Me connecter</Link>
        </Button>
      </div>
    </main>
  )
}
