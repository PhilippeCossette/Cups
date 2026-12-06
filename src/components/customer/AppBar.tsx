/**
 * The customer app's top bar: the café (logo + name) on the left, the member's account
 * on the right ("Me connecter", or their initial once logged in).
 *
 * On the home tab, the big header right below already shows the café's name, so the
 * bar's title only fades in once you scroll past it (like iOS large titles). On the
 * other tabs it's always there. Theme tokens only: the café's brand is on :root.
 */
import { useMotionValueEvent, useScroll, motion } from 'motion/react'
import { useState } from 'react'
import { CafeLogo } from '#/blocks/Hero'
import { Avatar, AvatarFallback } from '#/components/ui/avatar'
import { Button } from '#/components/ui/button'
import { memberInitial } from '#/lib/member-format'
import { cn } from '#/lib/utils'
import { useCustomerApp } from './CustomerApp'

/** How far to scroll on the home tab before the bar shows the café's name. */
const TITLE_AFTER_PX = 140

export function AppBar({ isHome }: { isHome: boolean }) {
  const { cafe, card, openLogin, openAccount } = useCustomerApp()
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > TITLE_AFTER_PX))

  const showTitle = !isHome || scrolled

  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md transition-colors',
        scrolled ? 'border-border' : 'border-transparent',
      )}
    >
      <div className="mx-auto flex h-14 max-w-md items-center gap-3 px-5">
        <motion.div
          initial={false}
          animate={{ opacity: showTitle ? 1 : 0, y: showTitle ? 0 : 6 }}
          transition={{ type: 'spring', stiffness: 400, damping: 34 }}
          className="flex min-w-0 items-center gap-2.5"
          aria-hidden={!showTitle}
        >
          <CafeLogo name={cafe.name} logoUrl={cafe.logoUrl} className="size-8" small />
          <span className="truncate font-display font-semibold tracking-tight">{cafe.name}</span>
        </motion.div>

        <div className="ml-auto shrink-0">
          {card.loggedIn ? (
            <button
              type="button"
              onClick={openAccount}
              aria-label="Mon compte"
              className="rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Avatar className="size-9">
                <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">
                  {memberInitial(card.name, card.phone)}
                </AvatarFallback>
              </Avatar>
            </button>
          ) : (
            // Not public yet (draft preview): nobody can log in, so the button is off.
            <Button size="sm" variant="secondary" className="rounded-full" onClick={openLogin} disabled={!openLogin}>
              Me connecter
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
