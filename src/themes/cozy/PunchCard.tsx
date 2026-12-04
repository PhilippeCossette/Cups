import { Coffee, Gift, Smartphone } from 'lucide-react'
import { motion } from 'motion/react'
import type { PublicProgram } from '#/server/cafe'
import type { PunchCardProps } from '../registry'

/** Columns for the stamp grid: 9 stamps → 5 + 4, 8 → 4 + 4, 5 → one row of 5. */
function columnsFor(needed: number) {
  return needed <= 5 ? needed : Math.min(5, Math.ceil(needed / 2))
}

const cardEnter = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
}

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
      <h2
        id="punchcard-title"
        className="font-(family-name:--font-heading) text-xl font-semibold tracking-tight"
      >
        {programs.length > 1 ? 'Tes cartes' : 'Ta carte'}
      </h2>

      {programs.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
          Le programme de fidélité arrive bientôt.
        </p>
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
    <motion.article
      {...cardEnter}
      transition={{ type: 'spring', stiffness: 220, damping: 26, delay: 0.08 + index * 0.08 }}
      className="rounded-xl border bg-card p-5 text-card-foreground shadow-sm"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-(family-name:--font-heading) text-lg font-semibold">{program.name}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Gift className="size-3.5" aria-hidden />
            {program.reward}
          </p>
        </div>
        {loggedIn && (
          <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-sm font-semibold text-secondary-foreground tabular-nums">
            {count}/{program.needed}
          </span>
        )}
      </header>

      <ol
        aria-label={`${count} ${pointsWord} sur ${program.needed}`}
        className="mt-5 grid gap-3"
        style={{ gridTemplateColumns: `repeat(${columnsFor(program.needed)}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: program.needed }, (_, i) => (
          <Stamp key={i} filled={i < count} order={i} stampUrl={stampUrl} />
        ))}
      </ol>

      <p className="mt-5 text-sm">
        {ready ? (
          <span className="font-semibold text-primary">Récompense prête : {program.reward}!</span>
        ) : loggedIn ? (
          <>
            Encore <strong className="tabular-nums">{remaining}</strong> {pointsWord} avant :{' '}
            {program.reward}
          </>
        ) : (
          <span className="text-muted-foreground">
            {program.needed} {pointsWord} = {program.reward}
          </span>
        )}
      </p>
    </motion.article>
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
    <motion.div
      {...cardEnter}
      transition={{ type: 'spring', stiffness: 220, damping: 26, delay: 0.3 }}
      className="rounded-xl bg-secondary p-5 text-center text-secondary-foreground"
    >
      <Smartphone className="mx-auto size-6 text-primary" aria-hidden />
      <p className="mt-2 font-medium">Connecte-toi pour voir tes {pointsWord}</p>
      <p className="mt-1 text-sm text-muted-foreground">Avec ton numéro de téléphone, sans mot de passe.</p>
      <motion.button
        type="button"
        onClick={onLogin}
        disabled={!onLogin}
        whileTap={{ scale: 0.97 }}
        className="mt-4 h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground transition-opacity disabled:opacity-60"
      >
        Me connecter
      </motion.button>
    </motion.div>
  )
}
