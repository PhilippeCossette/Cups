/**
 * The owner's setup wizard: logo → features → loyalty → infos → style → page → preview.
 *
 * How it works:
 * - The whole café is kept in ONE in-memory draft. The phone preview on the right is drawn
 *   from that draft, so every click shows instantly.
 * - Each "Continuer" checks the step with the SAME Zod schema the server uses (instant
 *   error messages), then saves that step. Leaving halfway loses nothing already saved.
 * - The list of steps comes from the page layout: no loyalty card on the page → no
 *   loyalty step; no info block → no info step.
 *
 * Plain shadcn (dashboard look). Only the phone preview wears the café's colors.
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Check, Loader2, Rocket, Smartphone } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useMemo, useState } from 'react'
import type { z } from 'zod'
import { usePublish } from '#/components/billing/usePublish'
import { CupsLogo } from '#/components/site/CupsLogo'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '#/components/ui/breadcrumb'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '#/components/ui/dialog'
import { Progress } from '#/components/ui/progress'
import {
  draftFromState,
  featuresOf,
  infoPayload,
  needsInfoStep,
  previewInfo,
  type Draft,
} from '#/components/onboarding/draft'
import { FeaturesStep } from '#/components/onboarding/FeaturesStep'
import { InfoStep, type InfoErrors } from '#/components/onboarding/InfoStep'
import { LayoutStep } from '#/components/onboarding/LayoutStep'
import { LogoStep } from '#/components/onboarding/LogoStep'
import { LoyaltyStep, type LoyaltyErrors } from '#/components/onboarding/LoyaltyStep'
import { PhonePreview } from '#/components/onboarding/PhonePreview'
import { PreviewStep } from '#/components/onboarding/PreviewStep'
import { StyleStep } from '#/components/onboarding/StyleStep'
import { layoutSchema, type AppTabId } from '#/lib/blocks'
import { FONTS, googleFontsHref, themeSchema } from '#/lib/cafe-config'
import { cafeInfoSchema } from '#/lib/cafe-info'
import { programsInput } from '#/lib/programs'
import { cn } from '#/lib/utils'
import {
  finishOnboardingStep,
  getOnboarding,
  saveFeaturesStep,
  saveInfoStep,
  saveLayoutStep,
  saveProgramsStep,
  saveStyleStep,
} from '#/server/onboarding.functions'

export const Route = createFileRoute('/dashboard/bienvenue')({
  loader: async () => {
    const result = await getOnboarding()
    if (!result.ok) {
      // Not logged in → login. Logged in but not the café's owner → their dashboard.
      throw redirect({ to: result.reason === 'UNAUTHENTICATED' ? '/connexion' : '/dashboard' })
    }
    return result.state
  },
  head: () => {
    // Every font offered, so the font buttons and the preview show the real fonts.
    const fonts = googleFontsHref(Object.keys(FONTS))
    return {
      meta: [{ title: 'Configurer mon café · Cups' }],
      links: fonts
        ? [
            { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
            { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
            { rel: 'stylesheet', href: fonts },
          ]
        : [],
    }
  },
  component: OnboardingWizard,
})

type StepId = 'logo' | 'features' | 'loyalty' | 'info' | 'style' | 'layout' | 'preview'

const STEP_LABELS: Record<StepId, string> = {
  logo: 'Logo',
  features: 'Fonctions',
  loyalty: 'Fidélité',
  info: 'Infos',
  style: 'Style',
  layout: 'Page',
  preview: 'Aperçu',
}

/** Which tab of the live preview each step is about, so the owner sees what they edit. */
const PREVIEW_TAB: Record<StepId, AppTabId> = {
  logo: 'accueil',
  features: 'accueil',
  loyalty: 'carte',
  info: 'infos',
  style: 'accueil',
  layout: 'accueil',
  preview: 'accueil',
}

function stepsFor(draft: Draft): StepId[] {
  const hasCard = draft.layout.some((b) => b.type === 'punchcard')
  return [
    'logo',
    'features',
    ...(hasCard ? (['loyalty'] as const) : []),
    ...(needsInfoStep(draft.layout) ? (['info'] as const) : []),
    'style',
    'layout',
    'preview',
  ]
}

/** A Zod error → { "socials.instagram": "message", "hours.2": "message", ... } */
function errorsByPath(error: z.ZodError, depth?: number): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const path = issue.path.slice(0, depth ?? issue.path.length).join('.')
    out[path] ??= issue.message
  }
  return out
}

function OnboardingWizard() {
  const state = Route.useLoaderData()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(() => draftFromState(state))
  const [stepId, setStepId] = useState<StepId>('logo')
  // +1 going forward, -1 going back: the steps slide in the matching direction.
  const [direction, setDirection] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loyaltyErrors, setLoyaltyErrors] = useState<LoyaltyErrors>({})
  const [infoErrors, setInfoErrors] = useState<InfoErrors>({})

  const steps = stepsFor(draft)
  // A step can disappear (e.g. the loyalty card was removed): fall back to the closest one.
  const index = Math.max(0, steps.indexOf(stepId))
  const current = steps[index]!
  const isLast = index === steps.length - 1
  // Last step of a Draft with no Subscription yet: "Aperçu → Publier".
  const canPublish = isLast && state.status === 'draft' && !state.hasSubscription
  const { publish, publishing, error: publishError } = usePublish()

  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  // What the preview shows: only valid info, and the programs as they'd look.
  const previewCafe = useMemo(
    () => ({
      name: draft.name,
      logoUrl: draft.logoUrl,
      stampUrl: draft.stampUrl,
      copy: draft.copy,
      info: previewInfo(draft.info),
      programs: draft.programs.map((p) => ({ id: p.key, name: p.name, needed: p.needed, reward: p.reward })),
    }),
    [draft],
  )
  // A few stamps already on each card, so the owner sees a card in use.
  const sampleProgress = useMemo(
    () => Object.fromEntries(draft.programs.map((p) => [p.key, Math.max(1, Math.floor(p.needed / 3))])),
    [draft.programs],
  )

  function goTo(target: StepId) {
    const targetIndex = steps.indexOf(target)
    if (targetIndex === -1) return
    setDirection(targetIndex > index ? 1 : -1)
    setStepId(target)
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** Checks and saves the current step. Returns false (with messages shown) if it can't. */
  async function saveStep(step: StepId): Promise<boolean> {
    switch (step) {
      case 'logo':
      case 'preview':
        return true // the logo is saved as soon as it's uploaded

      case 'features': {
        const layout = await saveFeaturesStep({ data: { features: featuresOf(draft.layout) } })
        update({ layout })
        return true
      }

      case 'loyalty': {
        const payload = {
          pointsWord: draft.copy.pointsWord,
          programs: draft.programs.map(({ id, name, needed, reward }) => ({ id, name, needed, reward })),
        }
        const parsed = programsInput.safeParse(payload)
        if (!parsed.success) {
          // Errors are shown next to the right card, found by its position in the list.
          const errors: LoyaltyErrors = { programs: {} }
          for (const issue of parsed.error.issues) {
            const [field, i, key] = issue.path
            if (field === 'pointsWord') errors.pointsWord ??= issue.message
            if (field === 'programs' && typeof i === 'number' && (key === 'name' || key === 'reward')) {
              const program = draft.programs[i]
              if (program) errors.programs![program.key] = { ...errors.programs![program.key], [key]: issue.message }
            }
          }
          setLoyaltyErrors(errors)
          return false
        }
        setLoyaltyErrors({})
        const saved = await saveProgramsStep({ data: parsed.data })
        // Remember the ids the server gave, so saving again updates instead of duplicating.
        setDraft((d) => ({
          ...d,
          programs: d.programs.map((p, i) => (saved[i] ? { ...p, id: saved[i].id } : p)),
        }))
        return true
      }

      case 'info': {
        const parsed = cafeInfoSchema.safeParse(infoPayload(draft.info))
        if (!parsed.success) {
          // Hours errors are shown per day ("hours.2"), whatever field inside the day.
          const errors = errorsByPath(parsed.error)
          const merged: InfoErrors = {}
          for (const [path, message] of Object.entries(errors)) {
            const key = path.startsWith('hours.') ? path.split('.').slice(0, 2).join('.') : path
            merged[key] ??= message
          }
          setInfoErrors(merged)
          return false
        }
        setInfoErrors({})
        await saveInfoStep({ data: parsed.data })
        return true
      }

      case 'style': {
        const parsed = themeSchema.safeParse(draft.theme)
        if (!parsed.success) {
          setError('Une couleur ou une police n’est pas valide. Choisis-en une autre.')
          return false
        }
        await saveStyleStep({ data: { theme: parsed.data } })
        return true
      }

      case 'layout': {
        const parsed = layoutSchema.safeParse(draft.layout)
        if (!parsed.success) {
          setError('Ta page a un problème. Vérifie tes blocs et réessaie.')
          return false
        }
        await saveLayoutStep({ data: { layout: parsed.data } })
        return true
      }
    }
  }

  async function run(action: () => Promise<void>) {
    setSaving(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      Sentry.captureException(err)
      console.error(err)
      setError('Impossible d’enregistrer pour l’instant. Vérifie ta connexion et réessaie.')
    } finally {
      setSaving(false)
    }
  }

  const next = () =>
    run(async () => {
      if (!(await saveStep(current))) return
      if (isLast) {
        await finishOnboardingStep()
        await navigate({ to: '/dashboard' })
        return
      }
      // Read the steps again: the features step may have just added/removed some.
      const nextSteps = stepsFor(draft)
      const target = nextSteps[nextSteps.indexOf(current) + 1]
      if (target) goTo(target)
    })

  /**
   * Same checks as "Terminer" (save + validate the current step), then marks the setup as
   * finished (publishing requires it), then opens Stripe Checkout.
   */
  const publishNow = () =>
    publish(async () => {
      setError(null)
      if (!(await saveStep(current))) return false
      await finishOnboardingStep()
      return true
    })
  // One message at a time: a step error first, else a publishing error.
  const shownError = error ?? publishError

  const saveAndQuit = () =>
    run(async () => {
      if (await saveStep(current)) await navigate({ to: '/dashboard' })
    })

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-muted/30">
        {/* ───── Top bar ───── */}
        <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
            <CupsLogo to="/dashboard" compact />
            <span className="h-5 w-px bg-border" aria-hidden />
            {/* "Tableau de bord" SAVES before leaving, like "Enregistrer et quitter":
                a breadcrumb must never lose what the owner just typed. */}
            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink asChild>
                    <button type="button" onClick={saveAndQuit} disabled={saving}>
                      Tableau de bord
                    </button>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:block" />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="truncate">Configuration · {draft.name}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <Button variant="ghost" size="sm" className="ml-auto shrink-0" onClick={saveAndQuit} disabled={saving}>
              Enregistrer et quitter
            </Button>
          </div>
          {/* Mobile: a slim progress bar instead of the step pills. */}
          <Progress value={((index + 1) / steps.length) * 100} className="h-1 rounded-none md:hidden" />
        </header>

        <div className="mx-auto max-w-6xl px-4 pt-6 pb-32 sm:px-6 lg:pt-10">
          <Stepper steps={steps} index={index} onSelect={(s) => !saving && goTo(s)} />
          <p className="mb-6 text-sm text-muted-foreground md:hidden">
            Étape {index + 1} sur {steps.length} · {STEP_LABELS[current]}
          </p>

          <div className="grid gap-10 lg:grid-cols-[1fr_340px] xl:gap-16">
            {/* ───── The step ───── */}
            <div className="min-w-0">
              <AnimatePresence mode="wait" custom={direction} initial={false}>
                <motion.div
                  key={current}
                  custom={direction}
                  variants={{
                    enter: (dir: number) => ({ opacity: 0, x: dir * 32 }),
                    center: { opacity: 1, x: 0 },
                    exit: (dir: number) => ({ opacity: 0, x: dir * -32 }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ type: 'spring', stiffness: 380, damping: 34, opacity: { duration: 0.15 } }}
                >
                  {current === 'logo' && (
                    <LogoStep cafeName={draft.name} logoUrl={draft.logoUrl} onChange={(logoUrl) => update({ logoUrl })} />
                  )}
                  {current === 'features' && (
                    <FeaturesStep layout={draft.layout} onChange={(layout) => update({ layout })} />
                  )}
                  {current === 'loyalty' && (
                    <LoyaltyStep
                      programs={draft.programs}
                      pointsWord={draft.copy.pointsWord}
                      errors={loyaltyErrors}
                      onProgramsChange={(programs) => update({ programs })}
                      onPointsWordChange={(pointsWord) => update({ copy: { ...draft.copy, pointsWord } })}
                    />
                  )}
                  {current === 'info' && (
                    <InfoStep
                      layout={draft.layout}
                      info={draft.info}
                      errors={infoErrors}
                      onChange={(info) => update({ info })}
                    />
                  )}
                  {current === 'style' && <StyleStep theme={draft.theme} onChange={(theme) => update({ theme })} />}
                  {current === 'layout' && <LayoutStep layout={draft.layout} onChange={(layout) => update({ layout })} />}
                  {current === 'preview' && <PreviewStep previewPath={draft.previewPath} />}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* ───── Live preview (desktop) ───── */}
            <aside className="hidden lg:block">
              <div className="sticky top-24">
                <PhonePreview
                  theme={draft.theme}
                  layout={draft.layout}
                  cafe={previewCafe}
                  sampleProgress={sampleProgress}
                  focusTab={PREVIEW_TAB[current]}
                />
              </div>
            </aside>
          </div>
        </div>

        {/* ───── Bottom bar: back / continue ───── */}
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] sm:px-6">
            <Button
              variant="ghost"
              onClick={() => index > 0 && goTo(steps[index - 1]!)}
              disabled={index === 0 || saving}
              className={cn(index === 0 && 'invisible')}
            >
              <ArrowLeft aria-hidden />
              Retour
            </Button>

            {/* Mobile: the preview opens in a dialog. */}
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="lg:hidden">
                  <Smartphone aria-hidden />
                  Aperçu
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[95dvh] w-auto overflow-y-auto border-0 bg-transparent p-0 shadow-none">
                <DialogTitle className="sr-only">Aperçu de ton app</DialogTitle>
                <PhonePreview
                  theme={draft.theme}
                  layout={draft.layout}
                  cafe={previewCafe}
                  sampleProgress={sampleProgress}
                  focusTab={PREVIEW_TAB[current]}
                />
              </DialogContent>
            </Dialog>

            <div className="ml-auto flex items-center gap-3">
              <AnimatePresence>
                {shownError && (
                  <motion.p
                    role="alert"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="hidden max-w-sm text-right text-sm text-destructive sm:block"
                  >
                    {shownError}
                  </motion.p>
                )}
              </AnimatePresence>
              {canPublish && (
                <Button onClick={publishNow} disabled={saving || publishing} className="min-w-40">
                  {publishing ? (
                    <Loader2 className="animate-spin" aria-label="Ouverture du paiement" />
                  ) : (
                    <>
                      <Rocket aria-hidden />
                      Publier mon café
                    </>
                  )}
                </Button>
              )}
              <Button
                onClick={next}
                disabled={saving || publishing}
                variant={canPublish ? 'outline' : 'default'}
                className="min-w-32"
              >
                {saving ? (
                  <Loader2 className="animate-spin" aria-label="Enregistrement" />
                ) : isLast ? (
                  <>
                    Terminer
                    <Check aria-hidden />
                  </>
                ) : (
                  <>
                    Continuer
                    <ArrowRight aria-hidden />
                  </>
                )}
              </Button>
            </div>
          </div>
          {/* Small screens: the error goes on its own line under the buttons. */}
          {shownError && (
            <p role="alert" className="px-4 pb-3 text-sm text-destructive sm:hidden">
              {shownError}
            </p>
          )}
        </footer>
      </div>
    </MotionConfig>
  )
}

/** Desktop step pills. Steps already passed can be clicked to go back. */
function Stepper({ steps, index, onSelect }: { steps: StepId[]; index: number; onSelect: (step: StepId) => void }) {
  return (
    <nav aria-label="Étapes" className="mb-10 hidden md:block">
      <ol className="flex items-center gap-1">
        {steps.map((step, i) => {
          const done = i < index
          const active = i === index
          return (
            <li key={step} className="flex flex-1 items-center gap-1 last:flex-none">
              <button
                type="button"
                onClick={() => done && onSelect(step)}
                disabled={!done}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'relative flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                  active && 'text-background',
                  done && 'text-foreground hover:bg-muted',
                  !active && !done && 'text-muted-foreground',
                )}
              >
                {/* The dark pill glides from step to step. */}
                {active && (
                  <motion.span
                    layoutId="active-step"
                    className="absolute inset-0 rounded-full bg-foreground"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}
                <span
                  className={cn(
                    'relative grid size-5 place-items-center rounded-full text-[11px] tabular-nums',
                    active ? 'bg-background text-foreground' : done ? 'bg-green-600 text-white' : 'border',
                  )}
                >
                  {done ? <Check className="size-3" strokeWidth={3} aria-hidden /> : i + 1}
                </span>
                <span className="relative">{STEP_LABELS[step]}</span>
              </button>
              {i < steps.length - 1 && (
                <span className="h-px flex-1 bg-border" aria-hidden>
                  <motion.span
                    className="block h-full origin-left bg-foreground"
                    initial={false}
                    animate={{ scaleX: done ? 1 : 0 }}
                    transition={{ duration: 0.3 }}
                  />
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
