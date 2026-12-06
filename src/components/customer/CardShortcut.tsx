/**
 * On the home tab, right under the café's header: a tap-able summary of the member's
 * card that opens "Ma carte". A member sees how close they are to their next reward;
 * a visitor sees what the club gives. Only when the café has a loyalty program.
 * Theme tokens only.
 */
import { Link } from '@tanstack/react-router'
import { ChevronRight, Gift } from 'lucide-react'
import { motion } from 'motion/react'
import { Card } from '#/components/ui/card'
import { appTabs } from '#/lib/blocks'
import { useCustomerApp } from './CustomerApp'

export function CardShortcut() {
  const { cafe, card, progress, rewardsAvailable } = useCustomerApp()
  // No loyalty program, or no "Ma carte" tab to open: nothing to point to.
  if (cafe.programs.length === 0 || !appTabs(cafe.layout).some((t) => t.id === 'carte')) return null

  const pointsWord = cafe.copy.pointsWord
  const member = card.loggedIn && card.joined && progress !== undefined

  // The program closest to its reward is the most motivating one to show.
  const ranked = cafe.programs
    .map((p) => {
      const count = Math.min(progress?.[p.id] ?? 0, p.needed)
      return { program: p, count, ready: (rewardsAvailable?.[p.id] ?? 0) > 0, ratio: count / p.needed }
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || b.ratio - a.ratio)
  const best = ranked[0]!
  const remaining = best.program.needed - best.count

  return (
    <Link to="/$slug/carte" params={{ slug: cafe.slug }} search={true} className="block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
      <motion.div whileTap={{ scale: 0.98 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
        <Card className="flex-row items-center gap-4 px-5 py-4 transition-shadow hover:shadow-md">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <Gift className="size-5" aria-hidden />
          </span>

          <div className="min-w-0 flex-1 space-y-1.5">
            {member ? (
              <>
                <p className="flex items-baseline justify-between gap-2 font-medium">
                  <span className="truncate">{best.ready ? 'Récompense prête!' : best.program.name}</span>
                  {!best.ready && (
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                      {best.count}/{best.program.needed}
                    </span>
                  )}
                </p>
                {best.ready ? (
                  <p className="truncate text-sm text-muted-foreground">{best.program.reward}</p>
                ) : (
                  <>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-secondary"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={best.program.needed}
                      aria-valuenow={best.count}
                      aria-label={`${best.count} ${pointsWord} sur ${best.program.needed}`}
                    >
                      <motion.div
                        className="h-full rounded-full bg-primary"
                        initial={{ width: 0 }}
                        animate={{ width: `${best.ratio * 100}%` }}
                        transition={{ type: 'spring', stiffness: 120, damping: 20, delay: 0.2 }}
                      />
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      Encore {remaining} avant : {best.program.reward}
                    </p>
                  </>
                )}
              </>
            ) : (
              <>
                <p className="truncate font-medium">Rejoins {cafe.copy.clubName}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {best.program.needed} {pointsWord}, puis {best.program.reward}
                </p>
              </>
            )}
          </div>

          <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        </Card>
      </motion.div>
    </Link>
  )
}
