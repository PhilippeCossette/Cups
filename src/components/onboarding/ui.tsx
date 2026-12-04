/**
 * Small building blocks shared by the wizard's steps. Plain shadcn (dashboard look).
 */
import { Check, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Badge } from '#/components/ui/badge'
import { cn } from '#/lib/utils'

export function StepHeader({ title, description }: { title: string; description: ReactNode }) {
  return (
    <header className="space-y-1.5">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <p className="text-pretty text-muted-foreground">{description}</p>
    </header>
  )
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.p
          id={id}
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="text-sm text-destructive"
        >
          {message}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

/**
 * A big selectable card (features, program type...). `role` lets it act as a checkbox
 * (several can be on) or a radio (only one).
 */
export function OptionCard({
  icon: Icon,
  title,
  description,
  selected,
  disabled,
  soon,
  role = 'checkbox',
  onClick,
}: {
  icon: LucideIcon
  title: string
  description: string
  selected: boolean
  disabled?: boolean
  /** Shows a "Bientôt" badge (and is disabled). */
  soon?: boolean
  role?: 'checkbox' | 'radio'
  onClick?: () => void
}) {
  const off = disabled || soon
  return (
    <motion.button
      type="button"
      role={role}
      aria-checked={selected}
      aria-disabled={off || undefined}
      disabled={off}
      onClick={onClick}
      whileTap={off ? undefined : { scale: 0.98 }}
      className={cn(
        'relative flex w-full items-start gap-4 rounded-xl border bg-card p-4 text-left transition-[border-color,box-shadow,background-color]',
        'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        selected ? 'border-primary shadow-sm ring-1 ring-primary' : 'hover:border-foreground/20 hover:bg-accent/40',
        off && 'cursor-not-allowed opacity-60 hover:border-border hover:bg-card',
      )}
    >
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-lg transition-colors',
          selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5 pr-6">
        <span className="flex items-center gap-2 font-medium">
          {title}
          {soon && (
            <Badge variant="secondary" className="font-normal">
              Bientôt
            </Badge>
          )}
        </span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
      <AnimatePresence>
        {selected && (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
            className="absolute top-3 right-3 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"
          >
            <Check className="size-3" strokeWidth={3} aria-hidden />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

/** Quick-pick suggestions under an input ("1 café gratuit", "grains"...). */
export function Suggestions({
  options,
  value,
  onPick,
  label,
}: {
  options: string[]
  value: string
  onPick: (value: string) => void
  label: string
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.toLowerCase() === value.trim().toLowerCase()
        return (
          <button
            key={option}
            type="button"
            onClick={() => onPick(option)}
            aria-pressed={active}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              active
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground',
            )}
          >
            {option}
          </button>
        )
      })}
    </div>
  )
}
