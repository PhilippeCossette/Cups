/**
 * Where Stripe sends the owner after Checkout. Shows "On finalise…" and switches to
 * "Votre café est en ligne" by itself as soon as the café is Active.
 *
 * 🔒 This page only READS the café's state (getPublishState, every 2 s). It never
 * publishes anything: anyone can type this URL. Only the verified Stripe webhook can make
 * a café Active. After a minute without news, it says so calmly and links back.
 * Plain shadcn, never café-themed.
 */
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { ArrowRight, Check, Clock, Copy, ExternalLink, Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { TRIAL_DAYS } from '#/lib/billing'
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
    return result.state
  },
  component: PublicationPage,
})

type Phase = 'waiting' | 'live' | 'slow'

function PublicationPage() {
  const initial = Route.useLoaderData()
  const [phase, setPhase] = useState<Phase>(initial.status === 'active' ? 'live' : 'waiting')
  const [cafeLink, setCafeLink] = useState(initial.cafeLink)

  useEffect(() => {
    if (phase !== 'waiting') return
    const started = Date.now()
    let stopped = false

    const timer = setInterval(async () => {
      if (Date.now() - started > GIVE_UP_MS) {
        setPhase('slow')
        return
      }
      try {
        const result = await getPublishState()
        if (stopped || !result.ok) return
        setCafeLink(result.state.cafeLink)
        if (result.state.status === 'active') setPhase('live')
      } catch {
        // A network hiccup: just ask again at the next tick.
      }
    }, POLL_MS)

    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [phase])

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-4">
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
            {phase === 'live' && <Live cafeLink={cafeLink} />}
            {phase === 'slow' && <Slow />}
          </motion.div>
        </AnimatePresence>
      </Card>
    </main>
  )
}

function Waiting() {
  return (
    <>
      <CardHeader className="items-center text-center">
        <Loader2 className="mb-2 size-10 animate-spin text-muted-foreground" aria-hidden />
        <CardTitle>On finalise…</CardTitle>
        <CardDescription>
          Paiement reçu. On met ton café en ligne, ça prend quelques secondes.
        </CardDescription>
      </CardHeader>
      <CardContent className="pb-6 text-center text-xs text-muted-foreground" aria-live="polite">
        Ne ferme pas cette page.
      </CardContent>
    </>
  )
}

function Live({ cafeLink }: { cafeLink: string }) {
  const [fullUrl, setFullUrl] = useState(cafeLink)
  const [copied, setCopied] = useState(false)
  // The full address needs the browser's location.
  useEffect(() => setFullUrl(new URL(cafeLink, window.location.origin).toString()), [cafeLink])

  async function copy() {
    await navigator.clipboard.writeText(fullUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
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
        <CardTitle>Votre café est en ligne!</CardTitle>
        <CardDescription>
          Ton essai gratuit de {TRIAL_DAYS} jours a commencé. Partage ce lien à tes clients.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2 pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-sm">{fullUrl}</span>
          <Button size="sm" variant="ghost" onClick={copy} aria-label="Copier le lien">
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
        </div>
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
          Ton paiement est bien reçu : ton café sera en ligne dans quelques minutes. Pas besoin de
          payer à nouveau.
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
