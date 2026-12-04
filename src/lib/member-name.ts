/**
 * The rules for a customer's first name, shared by the browser (instant feedback) and
 * the server (the real check: never trust what the browser sends).
 *
 * Pure: no database, no React. Safe to import on client and server.
 */
import { z } from 'zod'

export const MEMBER_NAME_MAX = 40

/**
 * "  marie   claire " → "marie claire".
 * - Spaces are tidied first (tabs/newlines become one space), then trimmed.
 * - 1 to 40 characters.
 * - No invisible "control" characters (\p{C}), which could mess up what staff see.
 *   Accents, hyphens and apostrophes (Marie-Ève, D'Arcy) are all fine.
 */
export const memberNameSchema = z
  .string()
  .max(200) // cheap guard before any processing
  .transform((s) => s.normalize('NFC').replace(/\s+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(1, 'Entre ton prénom.')
      .max(MEMBER_NAME_MAX, `${MEMBER_NAME_MAX} caractères maximum.`)
      .regex(/^[^\p{C}]+$/u, 'Ce prénom contient des caractères non permis.'),
  )

/** The cleaned name, or null if it isn't valid (e.g. an empty account name). */
export function cleanMemberName(raw: string | null | undefined): string | null {
  const result = memberNameSchema.safeParse(raw ?? '')
  return result.success ? result.data : null
}
