/**
 * Theme packs: every pack exports the SAME components with the SAME props.
 * A pack changes layout and motion personality, never the data it receives.
 * Colors and fonts always come from the café's CSS variables (bg-primary, bg-card,
 * var(--font-heading)...), never hardcoded inside a pack.
 */
import type { ComponentType } from 'react'
import type { PublicProgram } from '#/server/cafe'
import { cozy } from './cozy'

export type HeroProps = {
  name: string
  logoUrl: string | null
  clubName: string
  welcome: string
}

export type PunchCardProps = {
  programs: PublicProgram[]
  /** The café's word for points, e.g. "grains". */
  pointsWord: string
  stampUrl: string | null
  /**
   * Stamps per program id for the current member. Undefined = nobody is logged in,
   * so the card shows an empty "log in" state.
   */
  progress?: Record<string, number>
  /** Rewards waiting to be used, per program id (only when logged in). */
  rewardsAvailable?: Record<string, number>
  /** Opens phone login. The pack only shows the button; the app owns the login flow. */
  onLogin?: () => void
}

export type NewsPost = {
  id: string
  title: string
  body: string
  publishedAt: string // ISO date
}

export type NewsProps = {
  posts: NewsPost[]
}

export type ThemePack = {
  Hero: ComponentType<HeroProps>
  PunchCard: ComponentType<PunchCardProps>
  News: ComponentType<NewsProps>
}

export const themePacks: Record<string, ThemePack> = {
  cozy,
  // minimal: Phase 4
}

/** The café's pack, or `cozy` if that pack doesn't exist (yet). */
export function getThemePack(name: string): ThemePack {
  return themePacks[name] ?? cozy
}
