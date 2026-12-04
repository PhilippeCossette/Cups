/**
 * The setup wizard's in-memory draft: what the owner is editing, before it's saved.
 * The live phone preview is built from this draft, so every change shows instantly.
 *
 * Text fields are kept as plain strings while typing (an empty field is ""), then
 * turned into the stored shapes (CafeInfo...) when saving or previewing.
 */
import { BLOCKS, type BlockInstance, type FeatureBlock } from '#/lib/blocks'
import { DEFAULT_HOURS, parseInfo, type CafeInfo, type DayHours } from '#/lib/cafe-info'
import type { CafeCopy, CafeTheme } from '#/server/db/schema'
import type { OnboardingState } from '#/server/onboarding'

export type ProgramDraft = {
  /** Stable key for React lists (also used as the preview's program id). */
  key: string
  /** The saved program's id, once saved. */
  id?: string
  name: string
  needed: number
  reward: string
}

export type InfoDraft = {
  about: string
  address: string
  phone: string
  hours: DayHours[]
  socials: { instagram: string; facebook: string; tiktok: string; website: string }
}

export type Draft = {
  name: string
  slug: string
  logoUrl: string | null
  stampUrl: string | null
  layout: BlockInstance[]
  copy: CafeCopy
  programs: ProgramDraft[]
  info: InfoDraft
  theme: CafeTheme
  previewPath: string
}

export const newKey = () => Math.random().toString(36).slice(2, 10)

export function newProgram(index: number): ProgramDraft {
  return index === 0
    ? { key: newKey(), name: 'Carte café', needed: 9, reward: '1 café gratuit' }
    : { key: newKey(), name: 'Sacs de café', needed: 5, reward: '1 sac gratuit' }
}

export function draftFromState(state: OnboardingState): Draft {
  return {
    name: state.name,
    slug: state.slug,
    logoUrl: state.logoUrl,
    stampUrl: state.stampUrl,
    layout: state.layout,
    copy: state.copy,
    programs:
      state.programs.length > 0
        ? state.programs.map((p) => ({ key: p.id, ...p }))
        : [newProgram(0)],
    info: {
      about: state.info.about ?? '',
      address: state.info.address ?? '',
      phone: state.info.phone ?? '',
      hours: state.info.hours ?? DEFAULT_HOURS,
      socials: {
        instagram: state.info.socials?.instagram ?? '',
        facebook: state.info.socials?.facebook ?? '',
        tiktok: state.info.socials?.tiktok ?? '',
        website: state.info.socials?.website ?? '',
      },
    },
    theme: state.theme,
    previewPath: state.previewPath,
  }
}

/** The info as it will be saved: empty fields left out. */
export function infoPayload(info: InfoDraft) {
  return {
    about: info.about,
    address: info.address,
    phone: info.phone,
    hours: info.hours,
    socials: info.socials,
  }
}

/** The info for the PREVIEW: only valid values (never a half-typed or unsafe link). */
export function previewInfo(info: InfoDraft): CafeInfo {
  return parseInfo(infoPayload(info))
}

/** The features (optional blocks) currently on the page. */
export function featuresOf(layout: BlockInstance[]): FeatureBlock[] {
  return layout.filter((b) => !BLOCKS[b.type].required).map((b) => b.type as FeatureBlock)
}

/** Does the page show at least one info block (so the "Infos" step is needed)? */
export function needsInfoStep(layout: BlockInstance[]) {
  return layout.some((b) => ['hours', 'contact', 'social', 'about'].includes(b.type))
}
