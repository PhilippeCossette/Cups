/**
 * Customer home: renders the café's sections, in the café's order, with the café's pack.
 * Page layout is data (cafes.layout): a module the café doesn't use isn't in its list.
 *
 * The member's card is loaded on the server (getMyCard): the café comes from the slug,
 * the person from the session cookie. Logged out → empty card + "Me connecter".
 */
import { createFileRoute, getRouteApi, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { PhoneLogin } from '#/components/customer/PhoneLogin'
import { authClient, formatPhone } from '#/lib/auth-client'
import { getMyCard, joinMyCafe } from '#/server/member.functions'
import { getThemePack } from '#/themes/registry'

const cafeRoute = getRouteApi('/c/$slug')

export const Route = createFileRoute('/c/$slug/')({
  // `?apercu=7` → DEV-ONLY preview of a card with 7 stamps (see below).
  validateSearch: (search: Record<string, unknown>): { apercu?: number } => {
    const n = Number(search.apercu)
    return Number.isInteger(n) && n >= 0 && n <= 99 ? { apercu: n } : {}
  },
  loader: ({ params }) => getMyCard({ data: { slug: params.slug } }),
  component: CafeHome,
})

function CafeHome() {
  const cafe = cafeRoute.useLoaderData()
  const card = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { apercu } = Route.useSearch()
  const router = useRouter()
  const [loginOpen, setLoginOpen] = useState(false)
  const { Hero, PunchCard, News } = getThemePack(cafe.themePack)

  // DEV ONLY: fake stamp counts to preview the animation. `import.meta.env.DEV` is
  // false in production builds, so this branch is removed there.
  const preview =
    import.meta.env.DEV && apercu !== undefined
      ? Object.fromEntries(cafe.programs.map((p) => [p.id, Math.min(apercu, p.needed)]))
      : undefined

  const progress = preview ?? (card.loggedIn ? card.progress : undefined)
  const rewardsAvailable = !preview && card.loggedIn ? card.rewardsAvailable : undefined

  async function afterLogin() {
    // First visit at this café → creates the member row. Then reload the card.
    await joinMyCafe({ data: { slug } })
    await router.invalidate()
  }

  async function logout() {
    await authClient.signOut()
    await router.invalidate()
  }

  return (
    <div className="space-y-10">
      {cafe.layout.map((section) => {
        switch (section.type) {
          case 'hero':
            return (
              <Hero
                key="hero"
                name={cafe.name}
                logoUrl={cafe.logoUrl}
                clubName={cafe.copy.clubName}
                welcome={cafe.copy.welcome}
              />
            )
          case 'punchcard':
            return (
              <PunchCard
                key="punchcard"
                programs={cafe.programs}
                pointsWord={cafe.copy.pointsWord}
                stampUrl={cafe.stampUrl}
                progress={progress}
                rewardsAvailable={rewardsAvailable}
                onLogin={() => setLoginOpen(true)}
              />
            )
          case 'news':
            // News posts arrive with the dashboard: empty state until then.
            return cafe.features.news ? <News key="news" posts={[]} /> : null
        }
      })}

      {card.loggedIn && (
        <p className="text-center text-sm text-muted-foreground">
          Connecté·e : {formatPhone(card.phone)} ·{' '}
          <button type="button" onClick={logout} className="underline underline-offset-2">
            Me déconnecter
          </button>
        </p>
      )}

      <PhoneLogin open={loginOpen} onClose={() => setLoginOpen(false)} onLoggedIn={afterLogin} />
    </div>
  )
}
