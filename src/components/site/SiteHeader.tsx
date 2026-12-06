/**
 * The public site's navigation (landing page). Sticky, translucent, and on mobile a
 * menu button that opens the same links in a panel.
 *
 * Two calls to action, always visible: "Se connecter" (owners and staff who already
 * have an account) and "Devenir partenaire" (a café owner who wants an app).
 */
import { Link } from '@tanstack/react-router'
import { Menu, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Button } from '#/components/ui/button'
import { CupsLogo } from './CupsLogo'

/** In-page sections of the landing page (ids on its <section>s). */
export const SITE_SECTIONS = [
  { id: 'comment', label: 'Comment ça marche' },
  { id: 'fonctionnalites', label: 'Fonctionnalités' },
  { id: 'tarifs', label: 'Tarifs' },
  { id: 'faq', label: 'Questions' },
] as const

export function SiteHeader() {
  const [open, setOpen] = useState(false)

  // Escape closes the mobile menu, like any menu.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <CupsLogo />

        <nav aria-label="Principale" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {SITE_SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`/#${s.id}`}
                  className="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link to="/connexion">Se connecter</Link>
          </Button>
          <Button asChild className="hidden sm:inline-flex">
            <Link to="/inscription">Devenir partenaire</Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="menu-mobile"
            aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          >
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </Button>
        </div>
      </div>

      {/* ───── Mobile menu ───── */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.nav
            id="menu-mobile"
            aria-label="Menu"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            className="overflow-hidden border-t md:hidden"
          >
            <div className="space-y-1 px-4 py-4">
              {SITE_SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`/#${s.id}`}
                  onClick={() => setOpen(false)}
                  className="block rounded-md px-3 py-3 text-base hover:bg-muted"
                >
                  {s.label}
                </a>
              ))}
              <div className="grid gap-2 pt-3">
                <Button asChild size="lg">
                  <Link to="/inscription">Devenir partenaire</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link to="/connexion">Se connecter</Link>
                </Button>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
