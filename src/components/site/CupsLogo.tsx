/**
 * The Cups mark: a cup in a dark rounded square, plus the word "Cups".
 * Used on our own pages only (landing, login, dashboard). Never on a café's app.
 */
import { Link } from '@tanstack/react-router'
import { Coffee } from 'lucide-react'
import { cn } from '#/lib/utils'

type Props = {
  /** Where the logo leads: home for visitors, the dashboard once logged in. */
  to?: '/' | '/dashboard'
  /** Icon only (tight top bars on mobile). */
  compact?: boolean
  className?: string
}

export function CupsLogo({ to = '/', compact = false, className }: Props) {
  return (
    <Link
      to={to}
      className={cn('inline-flex shrink-0 items-center gap-2 font-semibold tracking-tight', className)}
      aria-label={to === '/' ? 'Cups, accueil' : 'Cups, tableau de bord'}
    >
      <span className="grid size-8 place-items-center rounded-lg bg-foreground text-background">
        <Coffee className="size-4" strokeWidth={2.5} aria-hidden />
      </span>
      {!compact && <span className="text-lg">Cups</span>}
    </Link>
  )
}
