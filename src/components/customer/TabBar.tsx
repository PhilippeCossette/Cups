/**
 * The customer app's bottom tab bar (Accueil / Ma carte / Infos), like a native app.
 * Each tab is a real page (/<slug>, /<slug>/carte, /<slug>/infos): the phone's back
 * button works, and a link or QR code can open a tab directly.
 *
 * Big touch targets, the safe area of phones without a home button, and a small bar
 * that glides to the active tab. Theme tokens only: the café's brand is on :root.
 */
import { Link } from '@tanstack/react-router'
import { House, Info, Stamp, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { AppTab, AppTabId } from '#/lib/blocks'
import { cn } from '#/lib/utils'

const ICON: Record<AppTabId, LucideIcon> = { accueil: House, carte: Stamp, infos: Info }

/** Each tab's page, as a route the router knows. */
const ROUTE = { accueil: '/$slug', carte: '/$slug/carte', infos: '/$slug/infos' } as const

type Props = {
  slug: string
  tabs: AppTab[]
  activeId: AppTabId
}

export function TabBar({ slug, tabs, activeId }: Props) {
  return (
    <nav
      aria-label="Onglets"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <ul
        className="mx-auto grid max-w-md"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((tab) => {
          const Icon = ICON[tab.id]
          const active = tab.id === activeId
          return (
            <li key={tab.id}>
              <Link
                to={ROUTE[tab.id]}
                params={{ slug }}
                // Keeps ?preview=… (the owner's draft preview link) from tab to tab.
                search={true}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors outline-none focus-visible:bg-muted',
                  active ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="tab-indicator"
                    className="absolute top-0 h-0.5 w-10 rounded-full bg-primary"
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                  />
                )}
                <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} aria-hidden />
                {tab.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
