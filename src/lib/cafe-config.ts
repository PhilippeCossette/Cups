/**
 * Validation + safe defaults for a café's customization data (theme, copy, layout, features).
 *
 * Used when READING (customer page: a bad value falls back to a default instead of
 * breaking the page) and, from Phase 2, when WRITING (dashboard branding editor).
 *
 * Pure functions only: no database, no React. Safe to import on client and server.
 */
import { z } from 'zod'
import type { CafeCopy, CafeFeatures, CafeTheme, Section } from '#/server/db/schema'

/* ───────────── Colors ───────────── */

/**
 * Only plain hex (#rgb, #rgba, #rrggbb, #rrggbbaa) or oklch(...) with numbers.
 * This is what stops CSS injection like `red; background:url(https://evil)`.
 */
export const colorSchema = z
  .string()
  .trim()
  .regex(
    /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|oklch\(\s*[0-9.]+%?\s+[0-9.]+\s+[0-9.]+(\s*\/\s*[0-9.]+%?)?\s*\))$/i,
    'Couleur invalide (hex ou oklch)',
  )

export const radiusSchema = z
  .string()
  .trim()
  .regex(/^(0|\d{1,2}(\.\d{1,3})?(rem|px))$/, 'Rayon invalide (ex. 1rem ou 12px)')

/* ───────────── Fonts (allowlist) ───────────── */

/**
 * Fonts a café can pick. Each maps to its Google Fonts family spec and a fallback
 * stack shown while it loads. A font not in this list falls back to the default.
 */
export const FONTS = {
  Inter: { google: 'Inter:wght@400..700', fallback: 'ui-sans-serif, system-ui, sans-serif' },
  'DM Sans': { google: 'DM+Sans:wght@400..700', fallback: 'ui-sans-serif, system-ui, sans-serif' },
  Nunito: { google: 'Nunito:wght@400..800', fallback: 'ui-sans-serif, system-ui, sans-serif' },
  Poppins: { google: 'Poppins:wght@400;500;600;700', fallback: 'ui-sans-serif, system-ui, sans-serif' },
  'Space Grotesk': {
    google: 'Space+Grotesk:wght@400..700',
    fallback: 'ui-sans-serif, system-ui, sans-serif',
  },
  Fraunces: { google: 'Fraunces:opsz,wght@9..144,400..700', fallback: 'ui-serif, Georgia, serif' },
  Lora: { google: 'Lora:wght@400..700', fallback: 'ui-serif, Georgia, serif' },
  'Playfair Display': {
    google: 'Playfair+Display:wght@400..800',
    fallback: 'ui-serif, Georgia, serif',
  },
} as const

export type FontName = keyof typeof FONTS
export const fontSchema = z.enum(Object.keys(FONTS) as [FontName, ...FontName[]])

/** CSS `font-family` value for an allowed font, e.g. `"Fraunces", ui-serif, Georgia, serif`. */
export function fontStack(font: string): string {
  const entry = FONTS[font as FontName]
  return entry ? `"${font}", ${entry.fallback}` : FONTS.Inter.fallback
}

/** One Google Fonts stylesheet URL for the given fonts (unknown fonts are skipped). */
export function googleFontsHref(fonts: string[]): string | null {
  const families = [...new Set(fonts)]
    .filter((f): f is FontName => f in FONTS)
    .map((f) => `family=${FONTS[f].google}`)
  if (families.length === 0) return null
  return `https://fonts.googleapis.com/css2?${families.join('&')}&display=swap`
}

/* ───────────── Theme ───────────── */

const themeFieldSchemas = {
  primary: colorSchema,
  primaryForeground: colorSchema,
  background: colorSchema,
  foreground: colorSchema,
  card: colorSchema,
  radius: radiusSchema,
  fontHeading: fontSchema,
  fontBody: fontSchema,
} satisfies Record<keyof CafeTheme, z.ZodType>

/** Strict schema: use it in the dashboard editor to reject bad input with a message. */
export const themeSchema = z.object(themeFieldSchemas)

/** Neutral, warm default used for any missing or invalid field. */
export const DEFAULT_THEME: CafeTheme = {
  primary: '#3F2A1D',
  primaryForeground: '#FFFFFF',
  background: '#FAF7F2',
  foreground: '#231A14',
  card: '#FFFFFF',
  radius: '1rem',
  fontHeading: 'Fraunces',
  fontBody: 'Inter',
}

/**
 * Forgiving parse for READING stored data: each invalid field falls back to its default,
 * so one bad color never breaks a café's whole page.
 */
export function parseTheme(raw: unknown): CafeTheme {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const theme = { ...DEFAULT_THEME }
  for (const key of Object.keys(themeFieldSchemas) as (keyof CafeTheme)[]) {
    const result = themeFieldSchemas[key].safeParse(input[key])
    if (result.success) theme[key] = result.data
  }
  return theme
}

/* ───────────── Copy (wording) ───────────── */

export const copySchema = z.object({
  clubName: z.string().trim().min(1).max(60),
  pointsWord: z.string().trim().min(1).max(30),
  welcome: z.string().trim().max(280),
})

export const DEFAULT_COPY: CafeCopy = { clubName: 'Le Club', pointsWord: 'points', welcome: '' }

export function parseCopy(raw: unknown): CafeCopy {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const copy = { ...DEFAULT_COPY }
  for (const key of Object.keys(copySchema.shape) as (keyof CafeCopy)[]) {
    const result = copySchema.shape[key].safeParse(input[key])
    if (result.success) copy[key] = result.data
  }
  return copy
}

/* ───────────── Layout + features ───────────── */

export const SECTION_TYPES = ['hero', 'punchcard', 'news'] as const
export const sectionSchema = z.object({ type: z.enum(SECTION_TYPES) })
export const layoutSchema = z.array(sectionSchema).max(SECTION_TYPES.length)

export const DEFAULT_LAYOUT: Section[] = [{ type: 'hero' }, { type: 'punchcard' }]

/** Keeps valid sections in their order, drops unknown ones and duplicates. */
export function parseLayout(raw: unknown): Section[] {
  if (!Array.isArray(raw)) return DEFAULT_LAYOUT
  const seen = new Set<string>()
  const layout: Section[] = []
  for (const item of raw) {
    const result = sectionSchema.safeParse(item)
    if (result.success && !seen.has(result.data.type)) {
      seen.add(result.data.type)
      layout.push(result.data)
    }
  }
  return layout.length > 0 ? layout : DEFAULT_LAYOUT
}

export const featuresSchema = z.object({
  news: z.boolean().optional(),
  walletPass: z.boolean().optional(),
  sms: z.boolean().optional(),
})

export function parseFeatures(raw: unknown): CafeFeatures {
  const result = featuresSchema.safeParse(raw)
  return result.success ? result.data : {}
}

/* ───────────── Theme → CSS variables ───────────── */

/**
 * Turns a café's 8 stored theme values into every CSS variable shadcn components use.
 * Variables we don't store (muted, border, ring...) are derived by mixing the stored
 * colors with `color-mix()`, so cafés only pick a few colors and everything stays coherent.
 */
export function themeToCssVars(theme: CafeTheme): Record<string, string> {
  const t = parseTheme(theme) // never trust: re-validate right before writing CSS
  const mix = (color: string, percent: number, base: string) =>
    `color-mix(in oklab, ${color} ${percent}%, ${base})`

  return {
    '--primary': t.primary,
    '--primary-foreground': t.primaryForeground,
    '--background': t.background,
    '--foreground': t.foreground,
    '--card': t.card,
    '--card-foreground': t.foreground,
    '--popover': t.card,
    '--popover-foreground': t.foreground,
    '--secondary': mix(t.primary, 10, t.background),
    '--secondary-foreground': t.foreground,
    '--accent': mix(t.primary, 10, t.background),
    '--accent-foreground': t.foreground,
    '--muted': mix(t.foreground, 6, t.background),
    '--muted-foreground': mix(t.foreground, 62, t.background),
    '--border': mix(t.foreground, 12, t.background),
    '--input': mix(t.foreground, 12, t.background),
    '--ring': mix(t.primary, 50, t.background),
    '--radius': t.radius,
    '--font-heading': fontStack(t.fontHeading),
    '--font-body': fontStack(t.fontBody),
  }
}

/**
 * The café's brand as one CSS rule on `:root`, for a <style> tag in the café layout.
 *
 * Why :root and not a wrapper <div>: dialogs and popovers are drawn in a "portal"
 * (directly under <body>), outside any wrapper. On :root, every shadcn component on
 * the page, portals included, gets the café's colors with no extra work.
 *
 * Safe to put in a <style> tag: every value went through themeToCssVars, which only lets
 * through validated colors/radius and allowlisted font stacks (no `;`, `}` or `<`).
 */
export function themeToCss(theme: CafeTheme): string {
  const declarations = Object.entries(themeToCssVars(theme))
    .map(([name, value]) => `${name}:${value}`)
    .join(';')
  return `:root{${declarations}}`
}
