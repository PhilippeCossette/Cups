/**
 * Landing page (wireframe). Its job: make a café owner want their own app, then send
 * them to "Devenir partenaire" (/inscription). Plain shadcn, never café-themed.
 *
 * WIREFRAME: the structure and the copy are real; the visuals are placeholders
 * (dashed boxes say what goes there) and the price is to be confirmed. Features that
 * aren't built yet say "Bientôt": the page never promises what the app can't do.
 */
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  ArrowRight,
  Bell,
  Check,
  CreditCard,
  LayoutDashboard,
  Palette,
  Smartphone,
  Stamp,
  Wallet,
} from 'lucide-react'
import { motion, MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { SiteFooter } from '#/components/site/SiteFooter'
import { SiteHeader } from '#/components/site/SiteHeader'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'
import { TRIAL_DAYS } from '#/lib/billing'
import { cn } from '#/lib/utils'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Cups · L’app de fidélité de ton café' },
      {
        name: 'description',
        content:
          'Ton app de fidélité, à tes couleurs, prête en une journée. Carte à tampons, membres et nouvelles pour les cafés indépendants.',
      },
    ],
  }),
  component: Landing,
})

/** Fades a block in as it scrolls into view (only once; off with "reduce motion"). */
function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ type: 'spring', stiffness: 260, damping: 30, delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/** A wireframe placeholder: says what will go here. */
function Placeholder({ label, className }: { label: string; className?: string }) {
  return (
    <div
      className={cn(
        'grid place-items-center rounded-xl border-2 border-dashed bg-muted/40 p-4 text-center text-xs text-muted-foreground',
        className,
      )}
    >
      {label}
    </div>
  )
}

/** Section title block, same rhythm everywhere. */
function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <p className="mb-3 text-sm font-medium text-muted-foreground">{eyebrow}</p>
      <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-pretty text-muted-foreground">{text}</p>}
    </div>
  )
}

function Landing() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh">
        <SiteHeader />
        <main>
          <Hero />
          <HowItWorks />
          <Features />
          <Pricing />
          <Faq />
          <FinalCta />
        </main>
        <SiteFooter />
      </div>
    </MotionConfig>
  )
}

/* ───────────── Hero ───────────── */

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-12 pb-20 sm:px-6 md:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
      <Reveal>
        <Badge variant="secondary" className="mb-5">
          Pour les cafés indépendants
        </Badge>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          Ton app de fidélité, à tes couleurs.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
          Carte à tampons, membres et nouvelles dans une app qui porte le nom de ton café. Prête en
          une journée, sans frais d’installation.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link to="/inscription">
              Devenir partenaire
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="#comment">Voir comment ça marche</a>
          </Button>
        </div>
        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          {[`${TRIAL_DAYS} jours d’essai gratuit`, 'Sans engagement', 'En français'].map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <Check className="size-4 text-green-600" aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      </Reveal>

      <Reveal delay={0.1} className="mx-auto w-full max-w-xs">
        <PhoneWireframe />
      </Reveal>
    </section>
  )
}

/** A phone drawn in wireframe style: what a member sees in their café's app. */
function PhoneWireframe() {
  return (
    <div
      className="relative rounded-[2.5rem] border-8 border-foreground/90 bg-background p-4 shadow-2xl"
      role="img"
      aria-label="Aperçu de l’app d’un café : logo, carte à tampons et nouvelles"
    >
      <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-foreground/15" />
      <div className="flex items-center gap-3">
        <div className="size-10 rounded-full border-2 border-dashed" />
        <div className="space-y-1.5">
          <div className="h-3 w-28 rounded bg-foreground/80" />
          <div className="h-2 w-20 rounded bg-muted-foreground/30" />
        </div>
      </div>

      <div className="mt-5 rounded-2xl border p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="h-2.5 w-24 rounded bg-foreground/70" />
          <span className="text-xs text-muted-foreground">7/9</span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 10 }, (_, i) => (
            <motion.div
              key={i}
              initial={{ scale: 0.6, opacity: 0 }}
              whileInView={{ scale: 1, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ type: 'spring', stiffness: 500, damping: 22, delay: 0.3 + i * 0.05 }}
              className={cn(
                'aspect-square rounded-full',
                i < 7 ? 'bg-foreground' : 'border-2 border-dashed border-muted-foreground/40',
              )}
            />
          ))}
        </div>
        <div className="mt-3 h-2 w-36 rounded bg-muted-foreground/30" />
      </div>

      <div className="mt-4 space-y-2 rounded-2xl border p-4">
        <div className="h-2.5 w-20 rounded bg-foreground/70" />
        <div className="h-2 w-full rounded bg-muted-foreground/25" />
        <div className="h-2 w-4/5 rounded bg-muted-foreground/25" />
      </div>
      <div className="mt-4 h-10 rounded-xl bg-foreground/90" />
    </div>
  )
}

/* ───────────── Comment ça marche ───────────── */

const STEPS = [
  {
    title: 'Crée ton compte',
    text: 'Ton courriel, un mot de passe, le nom de ton café. Deux minutes.',
  },
  {
    title: 'Personnalise ton app',
    text: 'Ton logo, tes couleurs, ton programme de fidélité. Tu vois le résultat en direct.',
  },
  {
    title: 'Publie et partage',
    text: 'Ton app est en ligne à ton adresse. Mets le code QR au comptoir : tes clients s’inscrivent avec leur numéro.',
  },
]

function HowItWorks() {
  return (
    <section id="comment" className="scroll-mt-20 border-t bg-muted/30 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle
          eyebrow="Comment ça marche"
          title="En ligne aujourd’hui, pas dans trois mois"
          text="Pas de développeur, pas de designer. Tu configures, on s’occupe du reste."
        />
        <ol className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <Reveal key={step.title} delay={i * 0.08}>
              <li className="h-full list-none">
                <Card className="h-full">
                  <CardHeader>
                    <span className="mb-2 grid size-9 place-items-center rounded-full bg-foreground text-sm font-semibold text-background">
                      {i + 1}
                    </span>
                    <CardTitle>{step.title}</CardTitle>
                    <CardDescription className="text-pretty">{step.text}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Placeholder label={`Capture : étape ${i + 1}`} className="aspect-video" />
                  </CardContent>
                </Card>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ───────────── Fonctionnalités ───────────── */

const FEATURES: { icon: typeof Stamp; title: string; text: string; soon?: boolean }[] = [
  {
    icon: Stamp,
    title: 'Carte à tampons',
    text: '« 9 cafés, le 10e offert. » Un ou plusieurs programmes, avec les mots de ton café.',
  },
  {
    icon: Palette,
    title: 'À tes couleurs',
    text: 'Ton logo, tes couleurs, tes polices, l’ordre de ta page. Tes clients voient TON café.',
  },
  {
    icon: Smartphone,
    title: 'Rien à télécharger',
    text: 'Tes clients ouvrent un lien et se connectent avec leur numéro de téléphone. Pas de mot de passe.',
  },
  {
    icon: Bell,
    title: 'Nouvelles',
    text: 'Un nouveau grain, un événement, un horaire des Fêtes : tes membres le voient dans l’app.',
  },
  {
    icon: LayoutDashboard,
    title: 'Ton tableau de bord',
    text: 'Configure ton app, gère ton abonnement et, bientôt, suis tes membres.',
  },
  {
    icon: CreditCard,
    title: 'Points automatiques avec Square',
    text: 'Ton client paie comme d’habitude, ses points s’ajoutent tout seuls. Tu gardes ta caisse.',
    soon: true,
  },
  {
    icon: Wallet,
    title: 'Apple Wallet et Google Wallet',
    text: 'Une carte de membre à tes couleurs, toujours dans le téléphone de tes clients.',
    soon: true,
  },
]

function Features() {
  return (
    <section id="fonctionnalites" className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle
          eyebrow="Fonctionnalités"
          title="Tout ce qu’il faut pour faire revenir tes clients"
          text="Une seule app, mise à jour pour tous les cafés : chaque nouveauté arrive chez toi sans rien faire."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text, soon }, i) => (
            <Reveal key={title} delay={(i % 3) * 0.06}>
              <Card className="h-full transition-shadow hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-lg bg-muted">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    {soon && <Badge variant="outline">Bientôt</Badge>}
                  </div>
                  <CardTitle className="text-base">{title}</CardTitle>
                  <CardDescription className="text-pretty">{text}</CardDescription>
                </CardHeader>
              </Card>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ───────────── Tarifs ───────────── */

const INCLUDED = [
  'Ton app à tes couleurs, à ton adresse',
  'Membres illimités',
  'Programmes de fidélité illimités',
  'Nouvelles et infos de ton café',
  'Toutes les nouveautés, sans frais',
  'Aucuns frais d’installation',
]

function Pricing() {
  return (
    <section id="tarifs" className="scroll-mt-20 border-t bg-muted/30 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionTitle
          eyebrow="Tarifs"
          title="Un seul forfait, tout compris"
          text={`Essaie gratuitement pendant ${TRIAL_DAYS} jours. Annule en tout temps.`}
        />
        <Reveal className="mx-auto max-w-md">
          <Card className="border-foreground/20 shadow-lg">
            <CardHeader className="text-center">
              <CardTitle>Cups</CardTitle>
              <div className="mt-2 flex items-baseline justify-center gap-1">
                {/* WIREFRAME: the real price comes from the Stripe plan, to confirm. */}
                <span className="rounded-md border-2 border-dashed px-3 text-4xl font-semibold tracking-tight">
                  XX $
                </span>
                <span className="text-muted-foreground">/ mois</span>
              </div>
              <CardDescription>Plus taxes · Prix à confirmer</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <ul className="space-y-3 text-sm">
                {INCLUDED.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" className="w-full">
                <Link to="/inscription">Commencer mon essai gratuit</Link>
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Ta carte est demandée à l’inscription, mais rien n’est prélevé avant la fin de
                l’essai.
              </p>
            </CardContent>
          </Card>
        </Reveal>
      </div>
    </section>
  )
}

/* ───────────── FAQ ───────────── */

const QUESTIONS = [
  {
    q: 'Est-ce que je dois changer de caisse?',
    a: 'Non. Tu gardes ta caisse. La connexion avec Square, pour ajouter les points automatiquement, arrive bientôt.',
  },
  {
    q: 'Mes clients doivent-ils télécharger une app?',
    a: 'Non. Ton app s’ouvre avec un simple lien ou le code QR au comptoir. Ils se connectent avec leur numéro de téléphone et un code reçu par texto.',
  },
  {
    q: 'Combien de temps pour être en ligne?',
    a: 'Environ 5 minutes de configuration : logo, fidélité, couleurs et page. Tu vois le résultat en direct, puis tu publies.',
  },
  {
    q: 'Est-ce que l’app est vraiment à mon nom?',
    a: 'Oui. Tes clients voient ton logo, tes couleurs et tes mots, à l’adresse de ton café. Pas une app générique.',
  },
  {
    q: 'Et si je veux arrêter?',
    a: 'Tu annules en tout temps depuis ton tableau de bord. Ton app est alors suspendue, mais rien n’est effacé : tu peux revenir quand tu veux.',
  },
]

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionTitle eyebrow="Questions" title="Les questions qu’on nous pose" />
        <div className="divide-y rounded-xl border">
          {QUESTIONS.map(({ q, a }) => (
            // Native <details>: keyboard and screen readers work with nothing to add.
            <details key={q} className="group px-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-medium">
                {q}
                <span
                  className="grid size-6 shrink-0 place-items-center rounded-full border text-muted-foreground transition-transform group-open:rotate-45"
                  aria-hidden
                >
                  +
                </span>
              </summary>
              <p className="pb-5 text-pretty text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ───────────── Final call to action ───────────── */

function FinalCta() {
  return (
    <section className="px-4 pb-20 sm:px-6">
      <Reveal className="mx-auto max-w-6xl">
        <div className="rounded-3xl bg-foreground px-6 py-14 text-center text-background sm:px-12">
          <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Ton café mérite sa propre app.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-background/70">
            Configure-la aujourd’hui, essaie-la {TRIAL_DAYS} jours gratuitement.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="secondary">
              <Link to="/inscription">
                Devenir partenaire
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="ghost"
              className="text-background hover:bg-background/10 hover:text-background"
            >
              <Link to="/connexion">J’ai déjà un compte</Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
