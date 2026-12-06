/**
 * The dashboard's frame: a top bar (Cups logo, breadcrumb, log out) around a page.
 * Every dashboard page uses it, so you always know where you are and how to go back.
 *
 *   <DashboardShell>                                  → Tableau de bord
 *   <DashboardShell crumbs={[{ label: 'Publication' }]}>  → Tableau de bord › Publication
 *
 * On a phone the breadcrumb becomes one "← Tableau de bord" back link (the app pattern
 * people expect there). Plain shadcn, never café-themed.
 */
import { Link, useRouter } from '@tanstack/react-router'
import { ChevronLeft, LogOut } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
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
import { authClient } from '#/lib/auth-client'
import { cn } from '#/lib/utils'

/** A page under the dashboard home. The home itself is always the first crumb. */
export type Crumb = { label: string }

type Props = {
  crumbs?: Crumb[]
  /** Extra buttons on the right of the top bar (before "Me déconnecter"). */
  actions?: ReactNode
  /** Classes for <main> (e.g. to center a single card). */
  className?: string
  children: ReactNode
}

export function DashboardShell({ crumbs = [], actions, className, children }: Props) {
  const router = useRouter()
  const atHome = crumbs.length === 0

  async function logout() {
    await authClient.signOut()
    await router.navigate({ to: '/connexion' })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-muted/30">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <CupsLogo to="/dashboard" compact />
          <span className="h-5 w-px bg-border" aria-hidden />

          {/* Phone: one back link (or the page name at home). */}
          <div className="min-w-0 sm:hidden">
            {atHome ? (
              <span className="text-sm font-medium">Tableau de bord</span>
            ) : (
              <Link
                to="/dashboard"
                className="-ml-1 flex items-center gap-0.5 rounded-md px-1 py-1 text-sm font-medium hover:bg-muted"
              >
                <ChevronLeft className="size-4" aria-hidden />
                Tableau de bord
              </Link>
            )}
          </div>

          {/* Larger screens: the full breadcrumb. */}
          <Breadcrumb className="hidden min-w-0 sm:block">
            <BreadcrumbList>
              <BreadcrumbItem>
                {atHome ? (
                  <BreadcrumbPage>Tableau de bord</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link to="/dashboard">Tableau de bord</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {crumbs.map((crumb) => (
                <Fragment key={crumb.label}>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
                  </BreadcrumbItem>
                </Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>

          <div className="ml-auto flex items-center gap-1">
            {actions}
            <Button variant="ghost" size="sm" onClick={logout} aria-label="Me déconnecter">
              <LogOut aria-hidden />
              <span className="hidden sm:inline">Me déconnecter</span>
            </Button>
          </div>
        </div>
      </header>

      <main className={cn('mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6', className)}>{children}</main>
    </div>
  )
}
