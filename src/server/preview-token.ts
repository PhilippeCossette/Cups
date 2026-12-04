/**
 * Signed preview links: let an owner open their DRAFT café on their own phone (by QR
 * code) without logging in there.
 *
 * A token says "café X may be VIEWED until time T", signed with HMAC-SHA256 using a key
 * derived from BETTER_AUTH_SECRET. It can't be forged or changed to another café
 * without that secret, it expires (24 h), and it only allows viewing: never logging in,
 * joining, or changing anything.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export const PREVIEW_TOKEN_TTL_SECONDS = 24 * 60 * 60

function key(): Buffer {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret || secret.length < 32) throw new Error('BETTER_AUTH_SECRET is missing or too short.')
  // A separate key for this purpose, so a preview token can never be confused with anything else.
  return createHmac('sha256', secret).update('cups:preview-token:v1').digest()
}

function sign(payload: string): string {
  return createHmac('sha256', key()).update(payload).digest('base64url')
}

/** A token allowing anyone with it to view this café until it expires. */
export function createPreviewToken(cafeId: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + PREVIEW_TOKEN_TTL_SECONDS
  const payload = Buffer.from(JSON.stringify({ c: cafeId, e: expires })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

/** True only for an untampered, unexpired token made for THIS café. */
export function verifyPreviewToken(token: string | null | undefined, cafeId: string, now = Date.now()): boolean {
  if (!token || token.length > 300) return false
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra !== undefined) return false

  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  // Constant-time comparison: the time taken never hints at how much of it was right.
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { c?: unknown; e?: unknown }
    return data.c === cafeId && typeof data.e === 'number' && data.e > now / 1000
  } catch {
    return false
  }
}
