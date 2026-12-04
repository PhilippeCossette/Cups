/**
 * Style presets for the onboarding: color palettes, font pairs, corner styles, and a
 * helper that builds a READABLE theme from just two colors.
 * Pure: safe to import on client and server.
 */
import type { CafeTheme } from '#/server/db/schema'
import type { FontName } from './cafe-config.ts'

export type ThemeColors = Pick<CafeTheme, 'primary' | 'primaryForeground' | 'background' | 'foreground' | 'card'>

export type Palette = { id: string; label: string; colors: ThemeColors }

export const PALETTES: Palette[] = [
  {
    id: 'espresso',
    label: 'Espresso',
    colors: { primary: '#3F2A1D', primaryForeground: '#FFFFFF', background: '#FAF7F2', foreground: '#231A14', card: '#FFFFFF' },
  },
  {
    id: 'cerise',
    label: 'Cerise',
    colors: { primary: '#B3202A', primaryForeground: '#FFFFFF', background: '#FBF6F1', foreground: '#2A1A17', card: '#FFFFFF' },
  },
  {
    id: 'sauge',
    label: 'Sauge',
    colors: { primary: '#4F6B4A', primaryForeground: '#FFFFFF', background: '#F4F6F0', foreground: '#1E2A1C', card: '#FFFFFF' },
  },
  {
    id: 'ocean',
    label: 'Océan',
    colors: { primary: '#1F4E79', primaryForeground: '#FFFFFF', background: '#F3F7FA', foreground: '#0F2233', card: '#FFFFFF' },
  },
  {
    id: 'terracotta',
    label: 'Terracotta',
    colors: { primary: '#A9502D', primaryForeground: '#FFFFFF', background: '#FCF5EF', foreground: '#3A2016', card: '#FFFFFF' },
  },
  {
    id: 'lavande',
    label: 'Lavande',
    colors: { primary: '#6B5B95', primaryForeground: '#FFFFFF', background: '#F7F5FB', foreground: '#241E33', card: '#FFFFFF' },
  },
  {
    id: 'minuit',
    label: 'Minuit',
    colors: { primary: '#E8B04B', primaryForeground: '#1A1408', background: '#14161C', foreground: '#ECEAE4', card: '#1E2129' },
  },
  {
    id: 'glacier',
    label: 'Glacier',
    colors: { primary: '#7DD3FC', primaryForeground: '#0B1220', background: '#0B1220', foreground: '#E5E7EB', card: '#111827' },
  },
]

export type FontPair = { id: string; label: string; heading: FontName; body: FontName }

export const FONT_PAIRS: FontPair[] = [
  { id: 'classique', label: 'Classique', heading: 'Fraunces', body: 'Inter' },
  { id: 'elegant', label: 'Élégant', heading: 'Playfair Display', body: 'Lora' },
  { id: 'moderne', label: 'Moderne', heading: 'Space Grotesk', body: 'Inter' },
  { id: 'doux', label: 'Doux', heading: 'Nunito', body: 'Nunito' },
  { id: 'epure', label: 'Épuré', heading: 'DM Sans', body: 'DM Sans' },
  { id: 'chaleureux', label: 'Chaleureux', heading: 'Lora', body: 'DM Sans' },
  { id: 'audacieux', label: 'Audacieux', heading: 'Poppins', body: 'Inter' },
]

export type RadiusOption = { id: string; label: string; value: string }

export const RADIUS_OPTIONS: RadiusOption[] = [
  { id: 'carre', label: 'Carré', value: '0.25rem' },
  { id: 'doux', label: 'Doux', value: '0.75rem' },
  { id: 'arrondi', label: 'Arrondi', value: '1.25rem' },
]

/* ───────────── Contrast ───────────── */

/** "#abc" / "#aabbcc" → [r, g, b] (0–255), or null for anything else. */
export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

/** WCAG relative luminance (0 = black, 1 = white). */
export function luminance(hex: string): number {
  const rgb = hexToRgb(hex)
  if (!rgb) return 0
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two colors (1 to 21). 4.5+ is readable for text. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

const LIGHT_TEXT = '#FFFFFF'
const DARK_TEXT = '#1A1A1A'

/** White or near-black: whichever reads better on this color. */
export function readableOn(hex: string): string {
  return contrastRatio(hex, LIGHT_TEXT) >= contrastRatio(hex, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT
}

/**
 * A full, readable color set from the two colors an owner picks: text colors are chosen
 * for contrast, and the card is white on light backgrounds, slightly lighter on dark ones.
 */
export function themeFromColors(primary: string, background: string): ThemeColors {
  const darkBackground = luminance(background) < 0.2
  return {
    primary,
    primaryForeground: readableOn(primary),
    background,
    foreground: darkBackground ? '#ECEAE4' : '#1C1917',
    card: darkBackground ? mixWithWhite(background, 0.06) : '#FFFFFF',
  }
}

/** Blends a hex color toward white by `amount` (0–1). */
function mixWithWhite(hex: string, amount: number): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  return `#${rgb
    .map((v) => Math.round(v + (255 - v) * amount).toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase()
}
