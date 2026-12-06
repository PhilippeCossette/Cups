/**
 * What every page of a café's customer app shares: the café, the member's card, and
 * the login / account sheets. The /<slug> layout provides it once; the tab pages, the
 * top bar and the tab bar read it with useCustomerApp().
 *
 * Why a context: the login sheet is opened from many places (top bar, punch card,
 * member card) but must exist ONCE, above every tab.
 */
import { useRouter } from '@tanstack/react-router'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { authClient } from '#/lib/auth-client'
import type { PublicCafe } from '#/server/cafe'
import { joinMyCafe, type MyCard } from '#/server/member.functions'
import { AccountSheet } from './AccountSheet'
import { NameOnboarding } from './NameOnboarding'
import { PhoneLogin } from './PhoneLogin'

type CustomerApp = {
  cafe: PublicCafe
  card: MyCard
  /** Stamps per program to SHOW (the member's, or a dev preview), undefined = logged out. */
  progress: Record<string, number> | undefined
  rewardsAvailable: Record<string, number> | undefined
  /** Opens the phone login. Undefined for a café that isn't public: nobody can join it yet. */
  openLogin: (() => void) | undefined
  openAccount: () => void
  /** Logged in (e.g. at another café) but not a member HERE yet: joins this café. */
  join: () => Promise<void>
}

const Context = createContext<CustomerApp | null>(null)

export function useCustomerApp(): CustomerApp {
  const app = useContext(Context)
  if (!app) throw new Error('useCustomerApp must be used inside <CustomerAppProvider>')
  return app
}

type Props = {
  cafe: PublicCafe
  card: MyCard
  /** DEV ONLY: fake stamp count for every program (`?apercu=7`), to preview the card. */
  fakeStamps?: number
  children: ReactNode
}

export function CustomerAppProvider({ cafe, card, fakeStamps, children }: Props) {
  const router = useRouter()
  const [loginOpen, setLoginOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)

  const fakeProgress =
    fakeStamps !== undefined
      ? Object.fromEntries(cafe.programs.map((p) => [p.id, Math.min(fakeStamps, p.needed)]))
      : undefined

  async function join() {
    // 🔒 The server takes the café from the slug and the person from the session cookie.
    await joinMyCafe({ data: { slug: cafe.slug } })
    await router.invalidate()
  }

  async function logout() {
    await authClient.signOut()
    setAccountOpen(false)
    await router.invalidate()
  }

  const app: CustomerApp = {
    cafe,
    card,
    progress: fakeProgress ?? (card.loggedIn ? card.progress : undefined),
    rewardsAvailable: !fakeProgress && card.loggedIn ? card.rewardsAvailable : undefined,
    openLogin: cafe.status === 'active' ? () => setLoginOpen(true) : undefined,
    openAccount: () => setAccountOpen(true),
    join,
  }

  return (
    <Context.Provider value={app}>
      {children}

      {/* After the SMS code: first visit at this café → join it (creates the member). */}
      <PhoneLogin open={loginOpen} onClose={() => setLoginOpen(false)} onLoggedIn={join} />

      {card.loggedIn && (
        <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} card={card} onLogout={logout} />
      )}

      {/* A member of this café without a first name yet. Waits for the login sheet to
          close so the two never overlap. */}
      <NameOnboarding
        open={!loginOpen && card.loggedIn && card.joined && !card.name}
        suggestedName={card.loggedIn ? card.suggestedName : null}
        onSaved={() => router.invalidate()}
      />
    </Context.Provider>
  )
}
