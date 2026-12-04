/**
 * Better Auth in the BROWSER: calls /api/auth/... for logging in and out.
 * It never decides what a user may see: the server checks that on every request
 * (src/server/session.ts).
 */
import { createAuthClient } from 'better-auth/react'
import { phoneNumberClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  plugins: [phoneNumberClient()],
})

/**
 * "819 555-0101", "(819) 555 0101", "18195550101" → "+18195550101".
 * Returns null if it isn't a North American number (same rule as the server).
 */
export function toE164(input: string): string | null {
  let digits = input.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  if (!/^[2-9]\d{9}$/.test(digits)) return null
  return `+1${digits}`
}

/** "+18195550101" → "819 555-0101" */
export function formatPhone(e164: string): string {
  const d = e164.replace(/^\+1/, '')
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}` : e164
}
