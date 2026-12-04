/**
 * Customer app layout: loads the café from the URL slug (on the server) and wraps every
 * customer page in the café's brand (CSS variables + fonts).
 * Everything inside <Outlet /> uses theme tokens (bg-primary, bg-card...) and so picks up
 * the café's colors automatically. The dashboard never goes through this layout.
 */
import { createFileRoute, notFound, Outlet } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import type { CSSProperties } from 'react'
import { googleFontsHref, themeToCssVars } from '#/lib/cafe-config'
import { getPublicCafe } from '#/server/cafe.functions'

export const Route = createFileRoute('/c/$slug')({
  loader: async ({ params }) => {
    const cafe = await getPublicCafe({ data: { slug: params.slug } })
    if (!cafe) throw notFound()
    return cafe
  },
  head: ({ loaderData: cafe }) => {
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
  const cafe = Route.useLoaderData()
  const cssVars = themeToCssVars(cafe.theme) // re-validated inside: only safe colors get through

  return (
    <div
      lang="fr"
      style={cssVars as CSSProperties}
      className="min-h-dvh bg-background font-sans text-foreground antialiased"
    >
      {/* When the page "bounces" past its edges on iOS, show the café's background, not white. */}
      <style>{`html,body{background:${cssVars['--background']}}`}</style>

      {/* reducedMotion="user": respects the phone's "reduce motion" accessibility setting. */}
      <MotionConfig reducedMotion="user">
        <main className="mx-auto w-full max-w-md px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),2.5rem)]">
          <Outlet />
        </main>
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
