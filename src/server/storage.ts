/**
 * Storing images (café logos, stamp images).
 *
 *   R2 configured (R2_* in .env) → uploaded to Cloudflare R2, served from R2_PUBLIC_URL.
 *   Development without R2       → saved in public/uploads/ (ignored by git), served by Vite.
 *   Tests                         → kept in memory, never written anywhere.
 *   Production without R2        → FAILS LOUDLY (never pretend an upload worked).
 *
 * Every key starts with the café's id (`cafes/<cafeId>/...`), decided on the server.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

const isProduction = process.env.NODE_ENV === 'production'
const isTest = Boolean(process.env.VITEST)

/* ───────────── Image checks ───────────── */

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB

export type ImageKind = { mime: 'image/png' | 'image/jpeg' | 'image/webp'; ext: 'png' | 'jpg' | 'webp' }

/**
 * What the file REALLY is, from its first bytes ("magic numbers"), whatever its name or
 * the type the browser claims. SVG is refused on purpose: it can contain scripts.
 */
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  const b = bytes
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' }
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' }
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' }
  }
  return null
}

export class UploadError extends Error {
  override name = 'UploadError'
}

/** Checks an uploaded image. Throws UploadError with a French message the owner can read. */
export function checkImage(bytes: Uint8Array): ImageKind {
  if (bytes.length === 0) throw new UploadError('Le fichier est vide.')
  if (bytes.length > MAX_IMAGE_BYTES) throw new UploadError('Image trop lourde (2 Mo maximum).')
  const kind = sniffImage(bytes)
  if (!kind) throw new UploadError('Format non supporté. Utilise une image PNG, JPG ou WebP.')
  return kind
}

/* ───────────── Storage ───────────── */

const testStore = new Map<string, Uint8Array>()
/** TEST ONLY: what was "uploaded" under a key. */
export function testStoredObject(key: string) {
  return isTest ? testStore.get(key) : undefined
}

function r2Config() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
    return null
  }
  return {
    accountId: R2_ACCOUNT_ID,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    bucket: R2_BUCKET,
    publicUrl: R2_PUBLIC_URL.replace(/\/+$/, ''),
  }
}

let client: S3Client | null = null

/** Saves the bytes under `key` and returns the public URL to show them. */
export async function putPublicObject(key: string, bytes: Uint8Array, contentType: string): Promise<string> {
  if (!/^[a-z0-9/_.-]+$/i.test(key) || key.includes('..')) throw new Error(`Unsafe storage key: ${key}`)

  if (isTest) {
    testStore.set(key, bytes)
    return `https://test.invalid/${key}`
  }

  const r2 = r2Config()
  if (r2) {
    client ??= new S3Client({
      region: 'auto',
      endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey },
    })
    await client.send(
      new PutObjectCommand({
        Bucket: r2.bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
        // The file name is random and never reused: browsers can keep it forever.
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    )
    return `${r2.publicUrl}/${key}`
  }

  if (isProduction) {
    throw new Error('Image storage is not configured (R2_* variables).')
  }

  // Development fallback: public/ is served by Vite at the site root.
  const path = join(process.cwd(), 'public', 'uploads', key)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, bytes)
  return `/uploads/${key}`
}
