/**
 * The member's card, at the top of "Ma carte": a wallet-style card in the café's color
 * with the café, the member's first name and since when they're a member. It's what
 * makes the app feel like "MY café's club".
 *
 * Only for a logged-in person: a visitor gets the punch card's "Me connecter" right
 * below instead (one invitation, not two). Logged in but not a member HERE yet (e.g.
 * joined another café): "Rejoindre le club". Theme tokens only.
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { Gift, Loader2 } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { CafeLogo } from '#/blocks/Hero'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { memberSinceLabel } from '#/lib/member-format'
import { useCustomerApp } from './CustomerApp'

export function MemberCard() {
  const { cafe, card, rewardsAvailable, join } = useCustomerApp()
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!card.loggedIn) return null

  const rewards = Object.values(rewardsAvailable ?? {}).reduce((sum, n) => sum + n, 0)
  const since = memberSinceLabel(card.memberSince)

  async function onJoin() {
    setJoining(true)
    setError(null)
    try {
      await join()
    } catch (err) {
      Sentry.captureException(err) // shown to the member AND reported, never swallowed
      setError('Impossible de rejoindre le club pour l’instant. Réessaie dans un moment.')
    }
    setJoining(false)
  }

  return (
    <div className="space-y-2">
      <motion.section
        aria-label="Ma carte de membre"
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="relative flex aspect-[1.586/1] flex-col overflow-hidden rounded-[calc(var(--radius)*1.5)] bg-primary p-6 text-primary-foreground shadow-lg"
      >
        {/* Decoration: soft circles in the café's own text color. */}
        <span className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full bg-primary-foreground/10" aria-hidden />
        <span className="pointer-events-none absolute top-20 -right-6 size-24 rounded-full bg-primary-foreground/5" aria-hidden />

        <div className="relative flex items-center gap-3">
          <CafeLogo
            name={cafe.name}
            logoUrl={cafe.logoUrl}
            className="size-10 ring-2 ring-primary-foreground/30"
            small
          />
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium tracking-[0.14em] uppercase opacity-80">
              {cafe.copy.clubName}
            </p>
            <p className="truncate font-display font-semibold">{cafe.name}</p>
          </div>
        </div>

        <div className="relative mt-auto flex items-end justify-between gap-3">
          {card.joined ? (
            <div className="min-w-0">
              <p className="truncate font-display text-2xl font-semibold tracking-tight">
                {card.name ?? 'Membre'}
              </p>
              {since && <p className="text-sm opacity-80">{since}</p>}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="font-display text-xl font-semibold">Pas encore membre ici</p>
              <Button
                variant="secondary"
                className="rounded-full"
                onClick={onJoin}
                disabled={joining || cafe.status !== 'active'}
              >
                {joining && <Loader2 className="animate-spin" aria-hidden />}
                Rejoindre le club
              </Button>
            </div>
          )}

          {rewards > 0 && (
            <Badge className="shrink-0 gap-1 rounded-full bg-primary-foreground px-2.5 py-1 text-primary">
              <Gift className="size-3.5" aria-hidden />
              {rewards === 1 ? '1 récompense' : `${rewards} récompenses`}
            </Badge>
          )}
        </div>
      </motion.section>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
