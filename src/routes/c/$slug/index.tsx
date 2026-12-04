/**
 * Customer home: renders the café's blocks, in the café's order (src/blocks/).
 * Page layout is data (cafes.layout): a block the café doesn't use isn't in its list.
 *
 * The member's card is loaded on the server (getMyCard): the café comes from the slug,
 * the person from the session cookie. Logged out → empty card + "Me connecter".
 */
import { createFileRoute, getRouteApi, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Hero } from '#/blocks/Hero'
import { News } from '#/blocks/News'
import { PunchCard } from '#/blocks/PunchCard'
import { NameOnboarding } from '#/components/customer/NameOnboarding'
import { PhoneLogin } from '#/components/customer/PhoneLogin'
import { authClient, formatPhone } from '#/lib/auth-client'
import { getMyCard, joinMyCafe } from '#/server/member.functions'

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
                // A draft has no customers yet: the button is shown, but disabled.
                onLogin={cafe.status === 'active' ? () => setLoginOpen(true) : undefined}
              />
            )
          case 'news':
            // News posts arrive with the dashboard: empty state until then.
            return cafe.features.news ? <News key="news" posts={[]} /> : null
        }
      })}

      {card.loggedIn && (
        <p className="text-center text-sm text-muted-foreground">
          Connecté·e : {card.name ? `${card.name} (${formatPhone(card.phone)})` : formatPhone(card.phone)} ·{' '}
          <button type="button" onClick={logout} className="underline underline-offset-2">
            Me déconnecter
          </button>
        </p>
      )}

      <PhoneLogin open={loginOpen} onClose={() => setLoginOpen(false)} onLoggedIn={afterLogin} />

      {/* Onboarding: a member of this café without a first name yet. Waits for the
          login sheet to close so the two never overlap. */}
      <NameOnboarding
        open={!loginOpen && card.loggedIn && card.joined && !card.name}
        suggestedName={card.loggedIn ? card.suggestedName : null}
        onSaved={() => router.invalidate()}
      />
    </div>
  )
}
