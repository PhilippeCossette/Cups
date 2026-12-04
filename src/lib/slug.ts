/**
 * Café links: `/c/<slug>` (and later `<slug>.cups.app`-style addresses).
 * Pure: safe to import on client and server.
 */
import { z } from 'zod'

/** Format only: lowercase letters, digits and single dashes, 2–63 characters. */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const SLUG_MIN = 2
export const SLUG_MAX = 63

/**
 * Words a café can't take: they could be confused with our own pages, or are kept for
 * custom domains / subdomains later (e.g. `admin.cups.app` must never be a café).
 */
export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'aide', 'auth', 'billing', 'blog', 'c', 'cafe', 'cafes', 'compte',
  'connexion', 'creer', 'cups', 'dashboard', 'dev', 'docs', 'help', 'inscription', 'login',
  'mail', 'new', 'null', 'root', 'signup', 'staff', 'static', 'status', 'support', 'test',
  'undefined', 'www',
])

/** Format check (used when READING a slug from a URL). */
export const slugFormatSchema = z.string().min(SLUG_MIN).max(SLUG_MAX).regex(SLUG_RE)

/** Full check for a NEW café's link, with French messages for the signup form. */
export const newCafeSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(SLUG_MIN, `Au moins ${SLUG_MIN} caractères.`)
  .max(SLUG_MAX, `${SLUG_MAX} caractères maximum.`)
  .regex(SLUG_RE, 'Lettres minuscules, chiffres et tirets seulement (ex. mon-cafe).')
  .refine((slug) => !RESERVED_SLUGS.has(slug), 'Ce lien est réservé. Choisis-en un autre.')

/** "Sacré Cœur Café!" → "sacre-coeur-cafe". Used to pre-fill the link from the name. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // accents: é → e
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '')
}

/** A café's name: what customers see. */
export const cafeNameSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(2, 'Entre le nom de ton café.')
      .max(60, '60 caractères maximum.')
      .regex(/^[^\p{C}]+$/u, 'Ce nom contient des caractères non permis.'),
  )
