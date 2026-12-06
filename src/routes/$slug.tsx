/**
 * Customer app layout: loads the café from the URL slug (on the server), applies the
 * café's brand (colors, radius, fonts) to the whole page, and wraps every tab in the
 * app frame: top bar, the page, bottom tab bar.
 *
 * The brand is written as CSS variables on :root (see themeToCss), so every shadcn
 * component (cards, buttons, dialogs drawn in portals...) picks it up automatically.
 * The <style> tag lives inside this layout: leaving /<slug> removes it, so the dashboard
 * goes back to the plain shadcn theme.
 *
 * The member's card is loaded here too, once for every tab: the café comes from the
 * slug, the person from the session cookie (never from the browser).
 */
import { createFileRoute, notFound, Outlet, useMatchRoute } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import { AppBar } from '#/components/customer/AppBar'
import { CustomerAppProvider } from '#/components/customer/CustomerApp'
import { TabBar } from '#/components/customer/TabBar'
import { appTabs, type AppTabId } from '#/lib/blocks'
import { googleFontsHref, themeToCss } from '#/lib/cafe-config'
import { cn } from '#/lib/utils'
import { getPublicCafe } from '#/server/cafe.functions'
import { getMyCard } from '#/server/member.functions'

type CafeSearch = {
  /** Signed token: the owner's phone can view a draft (QR code in onboarding). */
  preview?: string
  /** DEV ONLY: `?apercu=7` previews every card with 7 stamps. */
  apercu?: number
}

export const Route = createFileRoute('/$slug')({
  validateSearch: (search: Record<string, unknown>): CafeSearch => {
    const result: CafeSearch = {}
    if (typeof search.preview === 'string' && search.preview.length <= 300) result.preview = search.preview
    const n = Number(search.apercu)
    if (search.apercu !== undefined && Number.isInteger(n) && n >= 0 && n <= 99) result.apercu = n
    return result
  },
  loaderDeps: ({ search }) => ({ preview: search.preview }),
  loader: async ({ params, deps }) => {
    const [cafe, card] = await Promise.all([
      getPublicCafe({ data: { slug: params.slug, preview: deps.preview } }),
      getMyCard({ data: { slug: params.slug } }),
    ])
    if (!cafe) throw notFound()
    return { cafe, card }
  },
  head: ({ loaderData }) => {
    const cafe = loaderData?.cafe
    if (!cafe) return { meta: [{ title: 'Café introuvable' }] }
    const fonts = googleFontsHref([cafe.theme.fontHeading, cafe.theme.fontBody])
    return {
      meta: [
        { title: `${cafe.copy.clubName} · ${cafe.name}` },
        { name: 'description', content: cafe.copy.welcome || cafe.name },
        // Colors the phone's status bar / browser UI to match the café.
        { name: 'theme-color', content: cafe.theme.background },
      ],
      links: fonts
        ? [
            { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
            { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
            { rel: 'stylesheet', href: fonts },
          ]
        : [],
    }
  },
  component: CafeLayout,
  notFoundComponent: CafeNotFound,
})

function CafeLayout() {
  const { cafe, card } = Route.useLoaderData()
  const { apercu } = Route.useSearch()
  const matchRoute = useMatchRoute()

  const tabs = appTabs(cafe.layout)
  const activeId: AppTabId = matchRoute({ to: '/$slug/carte' })
    ? 'carte'
    : matchRoute({ to: '/$slug/infos' })
      ? 'infos'
      : 'accueil'
  // One tab only (just the header): no tab bar to show.
  const hasTabBar = tabs.length > 1

  return (
    <div lang="fr" className="min-h-dvh bg-background font-sans text-foreground antialiased">
      {/* The café's brand on :root. Values are re-validated inside themeToCss. */}
      <style>{themeToCss(cafe.theme)}</style>

      {/* reducedMotion="user": respects the phone's "reduce motion" accessibility setting. */}
      <MotionConfig reducedMotion="user">
        {/* `import.meta.env.DEV` is false in production builds: no fake stamps there. */}
        <CustomerAppProvider cafe={cafe} card={card} fakeStamps={import.meta.env.DEV ? apercu : undefined}>
          {/* Drafts only ever reach the café's own team: remind them it isn't public yet. */}
          {cafe.status !== 'active' && (
            <p role="status" className="bg-foreground px-4 py-2 text-center text-xs font-medium text-background">
              Aperçu · Ton café n’est pas encore publié. Toi seul·e le vois.
            </p>
          )}

          <AppBar isHome={activeId === 'accueil'} />

          <main
            className={cn(
              'mx-auto w-full max-w-md px-5 pt-2',
              // Room for the fixed tab bar (and the phone's home indicator) at the bottom.
              hasTabBar
                ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]'
                : 'pb-[max(env(safe-area-inset-bottom),2.5rem)]',
            )}
          >
            <Outlet />
          </main>

          {hasTabBar && <TabBar slug={cafe.slug} tabs={tabs} activeId={activeId} />}
        </CustomerAppProvider>
      </MotionConfig>
    </div>
  )
}

/** Unknown café: plain page (there's no brand to apply). */
function CafeNotFound() {
  return (
    <main lang="fr" className="grid min-h-dvh place-items-center p-8 text-center">
      <div>
        <h1 className="text-2xl font-semibold">Café introuvable</h1>
        <p className="mt-2 text-muted-foreground">
          Vérifie l’adresse, ou demande le lien à ton café.
        </p>
      </div>
    </main>
  )
}
