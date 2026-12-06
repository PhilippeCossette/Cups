/**
 * The block library: every block a café page can show, its category and its variants
 * (different looks for the same content). Page layout is data: `cafes.layout` is an
 * ordered list of BlockInstance, read with parseLayout and saved with layoutSchema.
 *
 * Pure: no React, no database. Safe to import on client and server.
 * The React components for each block live in src/blocks/.
 */
import { z } from 'zod'
import type { BlockInstance, BlockType } from '#/server/db/schema'

export type { BlockInstance, BlockType }

export type BlockCategory = 'entete' | 'fidelite' | 'nouvelles' | 'infos' | 'texte'

export const BLOCK_CATEGORIES: { id: BlockCategory; label: string }[] = [
  { id: 'entete', label: 'En-tête' },
  { id: 'fidelite', label: 'Fidélité' },
  { id: 'nouvelles', label: 'Nouvelles' },
  { id: 'infos', label: 'Infos' },
  { id: 'texte', label: 'Texte' },
]

export type BlockVariant = { id: string; label: string; description: string }

export type BlockDefinition = {
  label: string
  description: string
  category: BlockCategory
  /** The first variant is the default. */
  variants: [BlockVariant, ...BlockVariant[]]
  /** Required blocks can't be removed from a page. */
  required?: boolean
}

export const BLOCKS: Record<BlockType, BlockDefinition> = {
  hero: {
    label: 'En-tête',
    description: 'Ton logo, ton nom et ton mot de bienvenue.',
    category: 'entete',
    required: true,
    variants: [
      { id: 'centered', label: 'Centré', description: 'Logo rond au centre, chaleureux.' },
      { id: 'banner', label: 'Bannière', description: 'Une bande à ta couleur, logo à gauche.' },
      { id: 'minimal', label: 'Minimal', description: 'Juste ton nom, en grand.' },
    ],
  },
  punchcard: {
    label: 'Carte fidélité',
    description: 'Les tampons de tes clients, animés.',
    category: 'fidelite',
    variants: [
      { id: 'classic', label: 'Classique', description: 'Une grille de tampons.' },
      { id: 'compact', label: 'Compacte', description: 'Une barre de progression.' },
    ],
  },
  news: {
    label: 'Nouvelles',
    description: 'Tes annonces : nouveautés, événements, horaires spéciaux.',
    category: 'nouvelles',
    variants: [{ id: 'list', label: 'Liste', description: 'Les plus récentes en premier.' }],
  },
  hours: {
    label: 'Horaires',
    description: 'Tes heures d’ouverture, avec « Ouvert maintenant ».',
    category: 'infos',
    variants: [{ id: 'list', label: 'Liste', description: 'La semaine, jour par jour.' }],
  },
  contact: {
    label: 'Adresse & contact',
    description: 'Ton adresse (vers Google Maps) et ton téléphone.',
    category: 'infos',
    variants: [{ id: 'card', label: 'Carte', description: 'Adresse et téléphone cliquables.' }],
  },
  social: {
    label: 'Réseaux sociaux',
    description: 'Instagram, Facebook, TikTok, site web.',
    category: 'infos',
    variants: [{ id: 'buttons', label: 'Boutons', description: 'Un bouton par réseau.' }],
  },
  about: {
    label: 'À propos',
    description: 'Ton histoire en quelques lignes.',
    category: 'texte',
    variants: [{ id: 'card', label: 'Carte', description: 'Un court texte.' }],
  },
}

export const BLOCK_TYPES = Object.keys(BLOCKS) as BlockType[]

export const DEFAULT_LAYOUT: BlockInstance[] = [
  { id: 'hero', type: 'hero', variant: 'centered' },
  { id: 'punchcard', type: 'punchcard', variant: 'classic' },
]

export function defaultVariant(type: BlockType): string {
  return BLOCKS[type].variants[0].id
}

export function isValidVariant(type: BlockType, variant: unknown): variant is string {
  return typeof variant === 'string' && BLOCKS[type].variants.some((v) => v.id === variant)
}

/** A new block instance with its default look. The id is the type: each type appears once. */
export function newBlock(type: BlockType): BlockInstance {
  return { id: type, type, variant: defaultVariant(type) }
}

const blockTypeSchema = z.enum(BLOCK_TYPES as [BlockType, ...BlockType[]])

/**
 * Forgiving parse for READING stored layouts (never breaks a café's page):
 * keeps valid blocks in their order, drops unknown types and duplicates, replaces an
 * unknown variant with the default, and reads the old `{ type }` shape too.
 */
export function parseLayout(raw: unknown): BlockInstance[] {
  if (!Array.isArray(raw)) return DEFAULT_LAYOUT
  const seen = new Set<BlockType>()
  const layout: BlockInstance[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const type = blockTypeSchema.safeParse((item as { type?: unknown }).type)
    if (!type.success || seen.has(type.data)) continue
    seen.add(type.data)
    const variant = (item as { variant?: unknown }).variant
    layout.push({
      id: type.data,
      type: type.data,
      variant: isValidVariant(type.data, variant) ? variant : defaultVariant(type.data),
    })
  }
  return layout.length > 0 ? layout : DEFAULT_LAYOUT
}

/** Strict schema for SAVING a layout from the editor. */
export const layoutSchema = z
  .array(
    z.object({
      id: z.string().max(40),
      type: blockTypeSchema,
      variant: z.string().max(40),
    }),
  )
  .min(1)
  .max(BLOCK_TYPES.length)
  .superRefine((blocks, ctx) => {
    const seen = new Set<BlockType>()
    for (const block of blocks) {
      if (seen.has(block.type)) ctx.addIssue({ code: 'custom', message: `Bloc en double : ${block.type}` })
      seen.add(block.type)
      if (!isValidVariant(block.type, block.variant)) {
        ctx.addIssue({ code: 'custom', message: `Variante inconnue : ${block.type}/${block.variant}` })
      }
    }
    for (const [type, def] of Object.entries(BLOCKS)) {
      if (def.required && !seen.has(type as BlockType)) {
        ctx.addIssue({ code: 'custom', message: `Le bloc « ${def.label} » est obligatoire.` })
      }
    }
  })
  // Normalize ids: one block per type, so the type IS the id.
  .transform((blocks) => blocks.map((b) => ({ id: b.type, type: b.type, variant: b.variant })))

/* ───────────── Customer app tabs ───────────── */

/**
 * The customer app's tabs. Which tab a block lives in follows from its CATEGORY, so a
 * new block only needs a category: no tab list to keep up to date.
 * `path` is the page under /<slug> ('' = the café's home).
 */
export const APP_TABS = [
  { id: 'accueil', label: 'Accueil', path: '', categories: ['entete', 'nouvelles'] },
  { id: 'carte', label: 'Ma carte', path: 'carte', categories: ['fidelite'] },
  { id: 'infos', label: 'Infos', path: 'infos', categories: ['infos', 'texte'] },
] as const satisfies readonly { id: string; label: string; path: string; categories: readonly BlockCategory[] }[]

export type AppTabId = (typeof APP_TABS)[number]['id']

export type AppTab = {
  id: AppTabId
  label: string
  path: (typeof APP_TABS)[number]['path']
  /** This tab's blocks, in the café's own order. */
  blocks: BlockInstance[]
}

/**
 * The café's tabs, built from its layout: each block in the tab of its category, in the
 * café's order. Tabs keep a fixed order (Accueil, Ma carte, Infos), and a tab with no
 * block isn't shown. Accueil always exists (the header is required).
 */
export function appTabs(layout: BlockInstance[]): AppTab[] {
  return APP_TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
    path: tab.path,
    blocks: layout.filter((b) => (tab.categories as readonly BlockCategory[]).includes(BLOCKS[b.type].category)),
  })).filter((tab) => tab.blocks.length > 0)
}

/**
 * The page with ONE tab's blocks in a new order (the owner dragged them in the editor).
 * The other tabs keep their blocks and order. Order across tabs doesn't matter: the tabs
 * themselves always come in the same order.
 */
export function reorderTab(layout: BlockInstance[], tabId: AppTabId, blocks: BlockInstance[]): BlockInstance[] {
  return appTabs(layout).flatMap((tab) => (tab.id === tabId ? blocks : tab.blocks))
}

/* ───────────── Features (onboarding step 2) ───────────── */

/** What an owner picks in "Fonctionnalités": each one adds a block to the page. */
export const FEATURE_BLOCKS = ['punchcard', 'news', 'hours', 'contact', 'social', 'about'] as const
export type FeatureBlock = (typeof FEATURE_BLOCKS)[number]
export const pickedFeaturesSchema = z.array(z.enum(FEATURE_BLOCKS)).max(FEATURE_BLOCKS.length)

/**
 * The page after picking features: keeps the blocks already there (same order, same
 * variants) when still wanted, removes unpicked ones, and appends newly picked ones
 * in the catalog's order. Required blocks always stay.
 */
export function applyFeatures(layout: BlockInstance[], picked: readonly BlockType[]): BlockInstance[] {
  const wanted = new Set<BlockType>(picked)
  const kept = layout.filter((b) => BLOCKS[b.type].required || wanted.has(b.type))
  const present = new Set(kept.map((b) => b.type))
  for (const type of BLOCK_TYPES) {
    if (!present.has(type) && (BLOCKS[type].required || wanted.has(type))) {
      // A missing required block (old data) goes first; features go at the end.
      if (BLOCKS[type].required) kept.unshift(newBlock(type))
      else kept.push(newBlock(type))
    }
  }
  return kept
}
