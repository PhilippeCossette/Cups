/**
 * Where Stripe sends the owner after Checkout. Shows "On finalise…" and switches to
 * "Ton café est en ligne" by itself as soon as the café is Active.
 *
 * 🔒 This page only READS the café's state (getPublishState, every 2 s). It never
 * publishes anything: anyone can type this URL. Only the verified Stripe webhook can make
 * a café Active. After a minute without news, it says so calmly and links back.
 * Plain shadcn, never café-themed.
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { ArrowRight, Check, Clock, Copy, ExternalLink, Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { DashboardShell } from '#/components/dashboard/DashboardShell'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { getPublishState } from '#/server/billing.functions'

/** How often to ask, and how long before saying "it's taking longer than expected". */
const POLL_MS = 2_000
const GIVE_UP_MS = 60_000

export const Route = createFileRoute('/dashboard/publication')({
  head: () => ({ meta: [{ title: 'Publication · Cups' }] }),
  loader: async () => {
    const result = await getPublishState()
    if (!result.ok) {
      throw redirect({ to: result.reason === 'UNAUTHENTICATED' ? '/connexion' : '/dashboard' })
    }
    // A Suspended café can be here too: it just paid again and waits for the webhook.
    return result.state
  },
  component: PublicationPage,
})

/** waiting → the webhook hasn't arrived; active → the café is Active; slow → gave up asking. */
type Phase = 'waiting' | 'active' | 'slow'

function PublicationPage() {
  const initial = Route.useLoaderData()
  const [phase, setPhase] = useState<Phase>(initial.status === 'active' ? 'active' : 'waiting')
  const [cafeLink, setCafeLink] = useState(initial.cafeLink)

  useEffect(() => {
    if (phase !== 'waiting') return
    const started = Date.now()
    let stopped = false
    let reported = false

    const timer = setInterval(async () => {
      if (Date.now() - started > GIVE_UP_MS) {
        setPhase('slow')
        return
      }
      try {
        const result = await getPublishState()
        if (stopped) return
        if (!result.ok) {
          // Session expired while waiting: say so, don't pretend it's just slow.
          stopped = true
          window.location.assign('/connexion')
          return
        }
        setCafeLink(result.state.cafeLink)
        if (result.state.status === 'active') setPhase('active')
      } catch (err) {
        // Keep asking at the next tick (often a network hiccup), but never hide it:
        // reported to Sentry once per visit, not every 2 seconds.
        if (!reported) {
          reported = true
          Sentry.captureException(err)
        }
      }
    }, POLL_MS)

    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [phase])

  return (
    <DashboardShell crumbs={[{ label: 'Publication' }]} className="grid place-items-center">
      <Card className="w-full max-w-md overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phase}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            {phase === 'waiting' && <Waiting />}
            {phase === 'active' && <Active cafeLink={cafeLink} />}
            {phase === 'slow' && <Slow />}
          </motion.div>
        </AnimatePresence>
      </Card>
    </DashboardShell>
  )
}

function Waiting() {
  return (
    <>
      <CardHeader className="items-center text-center">
        <Loader2 className="mb-2 size-10 animate-spin text-muted-foreground" aria-hidden />
        <CardTitle>On finalise…</CardTitle>
        <CardDescription>
          On attend la confirmation de Stripe pour mettre ton café en ligne. Ça prend quelques
          secondes.
        </CardDescription>
      </CardHeader>
      <CardContent className="pb-6 text-center text-xs text-muted-foreground" aria-live="polite">
        Ne ferme pas cette page.
      </CardContent>
    </>
  )
}

function Active({ cafeLink }: { cafeLink: string }) {
  const [fullUrl, setFullUrl] = useState(cafeLink)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  // The full address needs the browser's location.
  useEffect(() => setFullUrl(new URL(cafeLink, window.location.origin).toString()), [cafeLink])

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // The browser refused (permissions): the link is on screen, selectable by hand.
      setCopyFailed(true)
    }
  }

  return (
    <>
      <CardHeader className="items-center text-center">
        <motion.div
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.1 }}
          className="mb-2 grid size-12 place-items-center rounded-full bg-green-600 text-white"
        >
          <Check className="size-6" strokeWidth={3} aria-hidden />
        </motion.div>
        <CardTitle>Ton café est en ligne!</CardTitle>
        <CardDescription>
          Tes clients peuvent maintenant s’inscrire. Partage-leur ce lien.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2 pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-sm select-all">{fullUrl}</span>
          <Button size="sm" variant="ghost" onClick={copy} aria-label="Copier le lien">
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
        </div>
        {copyFailed && (
          <p className="text-xs text-muted-foreground" role="status">
            Copie impossible ici : sélectionne le lien et copie-le à la main.
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="flex-1">
            <a href={cafeLink} target="_blank" rel="noopener">
              <ExternalLink aria-hidden />
              Voir mon café
            </a>
          </Button>
          <Button asChild variant="outline" className="flex-1">
            <Link to="/dashboard">
              Tableau de bord
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      </CardContent>
    </>
  )
}

function Slow() {
  return (
    <>
      <CardHeader className="items-center text-center">
        <Clock className="mb-2 size-10 text-muted-foreground" aria-hidden />
        <CardTitle>Ça prend plus de temps que prévu</CardTitle>
        <CardDescription>
          Stripe n’a pas encore confirmé. Si tu as payé, ton café sera en ligne dans quelques
          minutes : pas besoin de payer à nouveau. Ton tableau de bord t’indiquera où tu en es.
        </CardDescription>
      </CardHeader>
      <CardContent className="pb-6">
        <Button asChild variant="outline" className="w-full">
          <Link to="/dashboard">Retour au tableau de bord</Link>
        </Button>
      </CardContent>
    </>
  )
}
