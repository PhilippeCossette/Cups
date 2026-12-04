/**
 * Customer app layout: loads the café from the URL slug (on the server) and applies the
 * café's brand (colors, radius, fonts) to the whole page.
 *
 * The brand is written as CSS variables on :root (see themeToCss), so every shadcn
 * component (cards, buttons, dialogs drawn in portals...) picks it up automatically.
 * The <style> tag lives inside this layout: leaving /c/... removes it, so the dashboard
 * goes back to the plain shadcn theme.
 */
import { createFileRoute, notFound, Outlet } from '@tanstack/react-router'
import { MotionConfig } from 'motion/react'
import { googleFontsHref, themeToCss } from '#/lib/cafe-config'
import { getPublicCafe } from '#/server/cafe.functions'

export const Route = createFileRoute('/c/$slug')({
  // `?preview=<signed token>` → the owner's phone can view a draft (QR code in onboarding).
  validateSearch: (search: Record<string, unknown>): { preview?: string } =>
    typeof search.preview === 'string' && search.preview.length <= 300 ? { preview: search.preview } : {},
  loaderDeps: ({ search }) => ({ preview: search.preview }),
  loader: async ({ params, deps }) => {
    const cafe = await getPublicCafe({ data: { slug: params.slug, preview: deps.preview } })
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

  return (
    <div lang="fr" className="min-h-dvh bg-background font-sans text-foreground antialiased">
      {/* The café's brand on :root. Values are re-validated inside themeToCss. */}
      <style>{themeToCss(cafe.theme)}</style>

      {/* Drafts only ever reach the café's own staff: remind them it isn't public yet. */}
      {cafe.status !== 'active' && (
        <p
          role="status"
          className="sticky top-0 z-40 bg-foreground px-4 py-2 text-center text-xs font-medium text-background"
        >
          Aperçu · Ton café n’est pas encore publié. Toi seul·e le vois.
        </p>
      )}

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
