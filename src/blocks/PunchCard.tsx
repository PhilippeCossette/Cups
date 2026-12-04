/**
 * Punch card block: one card per reward program, with animated stamps.
 * shadcn components + theme tokens only: colors, radius and fonts come from the café.
 */
import { Coffee, Gift, Smartphone } from 'lucide-react'
import { motion } from 'motion/react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import type { PublicProgram } from '#/server/cafe'

export type PunchCardProps = {
  programs: PublicProgram[]
  /** The café's word for points, e.g. "grains". */
  pointsWord: string
  stampUrl: string | null
  /**
   * Stamps per program id for the current member. Undefined = nobody is logged in,
   * so the card shows an empty "log in" state.
   */
  progress?: Record<string, number>
  /** Rewards waiting to be used, per program id (only when logged in). */
  rewardsAvailable?: Record<string, number>
  /** Opens phone login. The block only shows the button; the page owns the login flow. */
  onLogin?: () => void
}

/** Columns for the stamp grid: 9 stamps → 5 + 4, 8 → 4 + 4, 5 → one row of 5. */
function columnsFor(needed: number) {
  return needed <= 5 ? needed : Math.min(5, Math.ceil(needed / 2))
}

const enter = { initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 } }
const MotionCard = motion.create(Card)

export function PunchCard({
  programs,
  pointsWord,
  stampUrl,
  progress,
  rewardsAvailable,
  onLogin,
}: PunchCardProps) {
  const loggedIn = progress !== undefined

  return (
    <section aria-labelledby="punchcard-title" className="space-y-4">
      <h2 id="punchcard-title" className="font-display text-xl font-semibold tracking-tight">
        {programs.length > 1 ? 'Tes cartes' : 'Ta carte'}
      </h2>

      {programs.length === 0 ? (
        <Card className="border-dashed py-6 text-center text-sm text-muted-foreground shadow-none">
          <CardContent>Le programme de fidélité arrive bientôt.</CardContent>
        </Card>
      ) : (
        programs.map((program, index) => (
          <ProgramCard
            key={program.id}
            program={program}
            index={index}
            pointsWord={pointsWord}
            stampUrl={stampUrl}
            count={loggedIn ? Math.min(progress[program.id] ?? 0, program.needed) : 0}
            rewards={rewardsAvailable?.[program.id] ?? 0}
            loggedIn={loggedIn}
          />
        ))
      )}

      {!loggedIn && programs.length > 0 && (
        <LoginPrompt pointsWord={pointsWord} onLogin={onLogin} />
      )}
    </section>
  )
}

function ProgramCard({
  program,
  index,
  pointsWord,
  stampUrl,
  count,
  rewards,
  loggedIn,
}: {
  program: PublicProgram
  index: number
  pointsWord: string
  stampUrl: string | null
  count: number
  rewards: number
  loggedIn: boolean
}) {
  const remaining = program.needed - count
  // A reward is waiting (the engine already moved its stamps off the card), or the
  // card is full (only possible in the dev preview).
  const ready = loggedIn && (rewards > 0 || remaining <= 0)

  return (
    <MotionCard
      {...enter}
      transition={{ type: 'spring', stiffness: 220, damping: 26, delay: 0.08 + index * 0.08 }}
      className="gap-5"
    >
      <CardHeader>
        <CardTitle className="font-display text-lg">{program.name}</CardTitle>
        <CardDescription className="flex items-center gap-1.5">
          <Gift className="size-3.5" aria-hidden />
          {program.reward}
        </CardDescription>
        {loggedIn && (
          <CardAction>
            <Badge variant="secondary" className="rounded-full px-2.5 py-1 text-sm tabular-nums">
              {count}/{program.needed}
            </Badge>
          </CardAction>
        )}
      </CardHeader>

      <CardContent>
        <ol
          aria-label={`${count} ${pointsWord} sur ${program.needed}`}
          className="grid gap-3"
          style={{ gridTemplateColumns: `repeat(${columnsFor(program.needed)}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: program.needed }, (_, i) => (
            <Stamp key={i} filled={i < count} order={i} stampUrl={stampUrl} />
          ))}
        </ol>
      </CardContent>

      <CardFooter className="text-sm">
        {ready ? (
          <span className="font-semibold text-primary">Récompense prête : {program.reward}!</span>
        ) : loggedIn ? (
          <span>
            Encore <strong className="tabular-nums">{remaining}</strong> {pointsWord} avant :{' '}
            {program.reward}
          </span>
        ) : (
          <span className="text-muted-foreground">
            {program.needed} {pointsWord} = {program.reward}
          </span>
        )}
      </CardFooter>
    </MotionCard>
  )
}

function Stamp({ filled, order, stampUrl }: { filled: boolean; order: number; stampUrl: string | null }) {
  return (
    <li className="relative aspect-square rounded-full border-2 border-dashed border-primary/25">
      {filled && (
        <motion.div
          initial={{ scale: 0, rotate: -25 }}
          animate={{ scale: 1, rotate: 0 }}
          // A bouncy "stamp hit", one after another.
          transition={{ type: 'spring', stiffness: 520, damping: 20, delay: 0.35 + order * 0.07 }}
          className="absolute -inset-0.5 grid place-items-center rounded-full bg-primary text-primary-foreground shadow-sm"
        >
          {stampUrl ? (
            <img src={stampUrl} alt="" className="size-3/5 object-contain" />
          ) : (
            <Coffee className="size-1/2" aria-hidden />
          )}
        </motion.div>
      )}
    </li>
  )
}

function LoginPrompt({ pointsWord, onLogin }: { pointsWord: string; onLogin?: () => void }) {
  return (
    <MotionCard
      {...enter}
      transition={{ type: 'spring', stiffness: 220, damping: 26, delay: 0.3 }}
      className="gap-4 border-transparent bg-secondary text-center text-secondary-foreground shadow-none"
    >
      <CardHeader className="justify-items-center">
        <Smartphone className="size-6 text-primary" aria-hidden />
        <CardTitle>Connecte-toi pour voir tes {pointsWord}</CardTitle>
        <CardDescription>Avec ton numéro de téléphone, sans mot de passe.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          size="lg"
          onClick={onLogin}
          disabled={!onLogin}
          className="h-12 w-full rounded-full text-base font-semibold transition-transform active:scale-[0.97]"
        >
          Me connecter
        </Button>
      </CardContent>
    </MotionCard>
  )
}
