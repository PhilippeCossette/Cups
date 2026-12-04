import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Home })

// Placeholder until the dashboard and customer app exist.
function Home() {
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-semibold">Cups</h1>
      <p className="mt-2 text-muted-foreground">
        Customer app: <code>/c/&lt;slug&gt;</code> · Dashboard: <code>/dashboard</code> (coming soon)
      </p>
    </main>
  )
}
