/**
 * Café links: `/<slug>` at the root of our domain (ADR-0001). Custom domains come later.
 * Pure: safe to import on client and server.
 */
import { z } from 'zod'

/** Format only: lowercase letters, digits and single dashes, 2–63 characters. */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const SLUG_MIN = 2
export const SLUG_MAX = 63

/**
 * Words a café can't take. Cafés live at the ROOT of our domain (`/<slug>`), next to our
 * own pages, so every top-level page name we might ever use must be here BEFORE a café
 * takes it (a printed QR code can't be renamed). Also keeps names for later subdomains.
 */
export const RESERVED_SLUGS = new Set([
  // Our pages, today and planned
  'a-propos', 'admin', 'aide', 'api', 'app', 'assets', 'auth', 'billing', 'blog', 'c', 'cafe',
  'cafes', 'compte', 'conditions', 'confidentialite', 'connexion', 'contact', 'creer', 'cups',
  'dashboard', 'docs', 'faq', 'help', 'inscription', 'legal', 'login', 'mot-de-passe-oublie',
  'prix', 'public', 'reinitialiser', 'signup', 'staff', 'static', 'status', 'support', 'tarifs',
  // Languages (a future /en or /fr version of our site)
  'en', 'fr',
  // Technical / never a real café
  'dev', 'mail', 'new', 'null', 'root', 'test', 'undefined', 'www',
])

/**
 * The path of a café's customer app: `/<slug>`. Every string link to a café is built
 * here, so the address format lives in ONE place. (Router `<Link to="/$slug">` is fine too.)
 * `previewToken` = a signed token that lets someone view a draft (owner's phone).
 */
export function cafePath(slug: string, previewToken?: string): string {
  const path = `/${slug}`
  return previewToken ? `${path}?preview=${encodeURIComponent(previewToken)}` : path
}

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
