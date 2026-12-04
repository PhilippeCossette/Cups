/**
 * The café's practical info (hours, address, phone, socials, "à propos"): validation for
 * saving, forgiving parse for reading, and helpers to build safe links.
 *
 * Socials are stored as HANDLES, never as raw URLs: we build every link ourselves, so a
 * stored value can never become a `javascript:` link or point somewhere unexpected.
 * Pure: safe to import on client and server.
 */
import { z } from 'zod'
import type { CafeInfo, CafeSocials, DayHours } from '#/server/db/schema'

export type { CafeInfo, CafeSocials, DayHours }

export const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const

export const DEFAULT_HOURS: DayHours[] = DAY_LABELS.map((_, i) => ({
  closed: i === 6,
  open: i >= 5 ? '08:00' : '07:00',
  close: i >= 5 ? '16:00' : '18:00',
}))

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const noControl = /^[^\p{C}]*$/u

/** "@moncafe", "instagram.com/moncafe/", "https://www.instagram.com/moncafe?x=1" → "moncafe". */
export function normalizeHandle(raw: string): string {
  let value = raw.trim()
  if (/^https?:\/\//i.test(value) || /^(www\.)?[a-z]+\.(com|net)\//i.test(value)) {
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
      value = url.pathname.split('/').filter(Boolean)[0] ?? ''
    } catch {
      return value
    }
  }
  return value.replace(/^@+/, '')
}

/** Empty string → undefined, so "cleared" fields disappear instead of being stored as "". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional())

const handle = (re: RegExp, message: string) =>
  optional(z.string().max(200).transform(normalizeHandle).pipe(z.string().regex(re, message)))

export const socialsSchema = z.object({
  instagram: handle(/^[A-Za-z0-9._]{1,30}$/, 'Nom Instagram invalide (ex. moncafe).'),
  facebook: handle(/^[A-Za-z0-9.\-]{1,50}$/, 'Nom de page Facebook invalide.'),
  tiktok: handle(/^[A-Za-z0-9._]{1,24}$/, 'Nom TikTok invalide.'),
  website: optional(
    z
      .string()
      .trim()
      .max(200)
      .transform((v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`))
      // A real domain ("moncafe.ca"), not "https://ftp:" or "https://localhost".
      .pipe(z.url({ protocol: /^https?$/, hostname: /^[^.]+(\.[^.]+)+$/, message: 'Adresse de site invalide.' })),
  ),
})

export const dayHoursSchema = z
  .object({
    closed: z.boolean(),
    open: z.string().regex(TIME_RE, 'Heure invalide.'),
    close: z.string().regex(TIME_RE, 'Heure invalide.'),
  })
  .refine((d) => d.closed || d.open < d.close, 'La fermeture doit être après l’ouverture.')

/** Strict schema for SAVING (onboarding / dashboard). */
export const cafeInfoSchema = z.object({
  // Line breaks are fine in a text; other invisible control characters aren't.
  about: optional(
    z
      .string()
      .trim()
      .max(500, '500 caractères maximum.')
      .regex(/^(?:[^\p{Cc}]|\n)*$/u, 'Caractères non permis.'),
  ),
  address: optional(z.string().trim().max(200).regex(noControl, 'Caractères non permis.')),
  phone: optional(
    z
      .string()
      .trim()
      .regex(/^[0-9 +().-]{7,25}$/, 'Numéro de téléphone invalide.'),
  ),
  hours: z.array(dayHoursSchema).length(7).optional(),
  socials: socialsSchema.optional(),
})

/**
 * Forgiving parse for READING: keeps each valid field, drops invalid ones (one bad
 * value never breaks the page).
 */
export function parseInfo(raw: unknown): CafeInfo {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const info: CafeInfo = {}
  const shape = cafeInfoSchema.shape
  for (const key of ['about', 'address', 'phone', 'hours'] as const) {
    const result = shape[key].safeParse(input[key])
    if (result.success && result.data !== undefined) Object.assign(info, { [key]: result.data })
  }
  const socialsRaw = (input.socials && typeof input.socials === 'object' ? input.socials : {}) as Record<
    string,
    unknown
  >
  const socials: CafeSocials = {}
  for (const key of ['instagram', 'facebook', 'tiktok', 'website'] as const) {
    const result = socialsSchema.shape[key].safeParse(socialsRaw[key])
    if (result.success && result.data !== undefined) socials[key] = result.data
  }
  if (Object.keys(socials).length > 0) info.socials = socials
  return info
}

/** The link for a social account. Handles were validated: they're safe in a URL path. */
export function socialUrl(kind: keyof CafeSocials, value: string): string {
  switch (kind) {
    case 'instagram':
      return `https://www.instagram.com/${value}/`
    case 'facebook':
      return `https://www.facebook.com/${value}`
    case 'tiktok':
      return `https://www.tiktok.com/@${value}`
    case 'website':
      return value
  }
}

/** Google Maps search link for an address. */
export function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}

/** "tel:" link: digits and + only. */
export function telUrl(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

/** "07:00" → "7 h", "07:30" → "7 h 30" (Québec style). */
export function formatTime(time: string): string {
  const [h, m] = time.split(':')
  return `${Number(h)} h${m && m !== '00' ? ` ${m}` : ''}`
}

/** Index into DAY_LABELS for a date: Monday = 0 … Sunday = 6. */
export function dayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

/** Is the café open at this moment, according to its hours? */
export function isOpenAt(hours: DayHours[], date: Date): boolean {
  const day = hours[dayIndex(date)]
  if (!day || day.closed) return false
  const now = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  return now >= day.open && now < day.close
}
