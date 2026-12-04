/**
 * Pure logic behind the setup wizard: page layouts, café info validation, colors,
 * image checks and signed preview links. No database needed.
 */
import { describe, expect, it } from 'vitest'
import { applyFeatures, DEFAULT_LAYOUT, layoutSchema, parseLayout } from '#/lib/blocks'
import { cafeInfoSchema, DEFAULT_HOURS, isOpenAt, normalizeHandle, parseInfo, socialUrl } from '#/lib/cafe-info'
import { contrastRatio, PALETTES, readableOn, themeFromColors } from '#/lib/palettes'
import { programsInput } from '#/lib/programs'
import { createPreviewToken, PREVIEW_TOKEN_TTL_SECONDS, verifyPreviewToken } from '#/server/preview-token'
import { checkImage, MAX_IMAGE_BYTES, sniffImage, UploadError } from '#/server/storage'

/* ───────────── Layout ───────────── */

describe('parseLayout (forgiving read)', () => {
  it('falls back to the default page for missing or empty data', () => {
    expect(parseLayout(undefined)).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout([])).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout('nope')).toEqual(DEFAULT_LAYOUT)
  })

  it('drops unknown blocks and duplicates, fixes unknown variants, keeps the order', () => {
    expect(
      parseLayout([
        { type: 'news' },
        { type: 'bogus' },
        { type: 'hero', variant: 'banner' },
        { type: 'news', variant: 'list' },
        { type: 'punchcard', variant: '<script>' },
      ]),
    ).toEqual([
      { id: 'news', type: 'news', variant: 'list' },
      { id: 'hero', type: 'hero', variant: 'banner' },
      { id: 'punchcard', type: 'punchcard', variant: 'classic' },
    ])
  })
})

describe('layoutSchema (strict save)', () => {
  const ok = [
    { id: 'whatever', type: 'hero', variant: 'minimal' },
    { id: 'x', type: 'hours', variant: 'list' },
  ]

  it('accepts a valid page and makes each id its type', () => {
    expect(layoutSchema.parse(ok)).toEqual([
      { id: 'hero', type: 'hero', variant: 'minimal' },
      { id: 'hours', type: 'hours', variant: 'list' },
    ])
  })

  it('refuses a page without the required header', () => {
    expect(layoutSchema.safeParse([{ id: 'news', type: 'news', variant: 'list' }]).success).toBe(false)
  })

  it('refuses the same block twice', () => {
    expect(layoutSchema.safeParse([...ok, { id: 'h2', type: 'hero', variant: 'centered' }]).success).toBe(false)
  })

  it('refuses unknown blocks and unknown variants', () => {
    expect(layoutSchema.safeParse([...ok, { id: 'z', type: 'iframe', variant: 'x' }]).success).toBe(false)
    expect(layoutSchema.safeParse([{ id: 'hero', type: 'hero', variant: 'giant' }]).success).toBe(false)
  })
})

describe('applyFeatures', () => {
  const page = [
    { id: 'punchcard', type: 'punchcard' as const, variant: 'compact' },
    { id: 'hero', type: 'hero' as const, variant: 'banner' },
  ]

  it('keeps existing blocks (order and look) and appends new ones', () => {
    expect(applyFeatures(page, ['punchcard', 'hours'])).toEqual([
      ...page,
      { id: 'hours', type: 'hours', variant: 'list' },
    ])
  })

  it('removes unpicked features but never the header', () => {
    expect(applyFeatures(page, [])).toEqual([{ id: 'hero', type: 'hero', variant: 'banner' }])
  })

  it('puts back a missing header first', () => {
    expect(applyFeatures([{ id: 'news', type: 'news', variant: 'list' }], ['news'])).toEqual([
      { id: 'hero', type: 'hero', variant: 'centered' },
      { id: 'news', type: 'news', variant: 'list' },
    ])
  })
})

/* ───────────── Café info ───────────── */

describe('cafeInfoSchema', () => {
  it.each([
    ['@moncafe', 'moncafe'],
    ['instagram.com/moncafe/', 'moncafe'],
    ['https://www.instagram.com/moncafe?igsh=abc', 'moncafe'],
  ])('reads the Instagram handle from %j', (input, handle) => {
    expect(normalizeHandle(input)).toBe(handle)
    expect(cafeInfoSchema.parse({ socials: { instagram: input } }).socials?.instagram).toBe(handle)
  })

  it('refuses handles with characters that could escape the link', () => {
    for (const bad of ['mon café', 'a/b', '"><script>', 'a?b=c']) {
      expect(cafeInfoSchema.safeParse({ socials: { instagram: bad } }).success, bad).toBe(false)
    }
  })

  it('only accepts http(s) websites, adding https:// when missing', () => {
    expect(cafeInfoSchema.parse({ socials: { website: 'moncafe.ca' } }).socials?.website).toBe('https://moncafe.ca')
    expect(cafeInfoSchema.safeParse({ socials: { website: 'javascript:alert(1)' } }).success).toBe(false)
  })

  it('turns cleared fields into "not set"', () => {
    expect(cafeInfoSchema.parse({ about: '  ', phone: '', socials: { tiktok: '' } })).toEqual({ socials: {} })
  })

  it('keeps line breaks in "à propos" but refuses other control characters', () => {
    expect(cafeInfoSchema.parse({ about: 'Ligne 1\nLigne 2' }).about).toBe('Ligne 1\nLigne 2')
    expect(cafeInfoSchema.safeParse({ about: 'bip\u0007' }).success).toBe(false)
  })

  it('checks opening hours: 7 days, valid times, closing after opening', () => {
    expect(cafeInfoSchema.safeParse({ hours: DEFAULT_HOURS }).success).toBe(true)
    expect(cafeInfoSchema.safeParse({ hours: DEFAULT_HOURS.slice(0, 6) }).success).toBe(false)
    const backwards = DEFAULT_HOURS.map((d, i) => (i === 2 ? { closed: false, open: '18:00', close: '07:00' } : d))
    const result = cafeInfoSchema.safeParse({ hours: backwards })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['hours', 2])
    // A closed day's times don't matter.
    const closed = DEFAULT_HOURS.map((d, i) => (i === 2 ? { closed: true, open: '18:00', close: '07:00' } : d))
    expect(cafeInfoSchema.safeParse({ hours: closed }).success).toBe(true)
  })

  it('parseInfo keeps the valid fields and drops the bad ones', () => {
    expect(parseInfo({ phone: 'abc', address: '1 rue X', socials: { instagram: 'ok_name', website: 'ftp:' } })).toEqual({
      address: '1 rue X',
      socials: { instagram: 'ok_name' },
    })
    expect(parseInfo(null)).toEqual({})
  })

  it('builds social links itself', () => {
    expect(socialUrl('instagram', 'moncafe')).toBe('https://www.instagram.com/moncafe/')
    expect(socialUrl('tiktok', 'moncafe')).toBe('https://www.tiktok.com/@moncafe')
  })

  it('isOpenAt follows the hours (Monday = first day)', () => {
    const monday = (h: number) => new Date(2026, 11, 7, h, 0) // 7 Dec 2026 is a Monday
    expect(isOpenAt(DEFAULT_HOURS, monday(8))).toBe(true)
    expect(isOpenAt(DEFAULT_HOURS, monday(6))).toBe(false)
    expect(isOpenAt(DEFAULT_HOURS, monday(18))).toBe(false) // closes at 18:00
    expect(isOpenAt(DEFAULT_HOURS, new Date(2026, 11, 13, 10, 0))).toBe(false) // Sunday: closed
  })
})

/* ───────────── Reward programs input ───────────── */

describe('programsInput', () => {
  const program = { name: 'Carte café', needed: 9, reward: '1 café gratuit' }

  it('accepts 1 to 3 programs', () => {
    expect(programsInput.safeParse({ pointsWord: 'grains', programs: [program] }).success).toBe(true)
    expect(programsInput.safeParse({ pointsWord: 'grains', programs: [] }).success).toBe(false)
    expect(programsInput.safeParse({ pointsWord: 'grains', programs: Array(4).fill(program) }).success).toBe(false)
  })

  it('refuses empty names/rewards and silly counts', () => {
    for (const bad of [{ name: ' ' }, { reward: '' }, { needed: 1 }, { needed: 21 }, { needed: 4.5 }]) {
      expect(programsInput.safeParse({ pointsWord: 'grains', programs: [{ ...program, ...bad }] }).success).toBe(false)
    }
  })
})

/* ───────────── Colors ───────────── */

describe('palettes', () => {
  it('every ready-made palette has readable button text', () => {
    for (const p of PALETTES) {
      expect(contrastRatio(p.colors.primary, p.colors.primaryForeground), p.id).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(p.colors.background, p.colors.foreground), p.id).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('contrastRatio: black on white is 21, a color on itself is 1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21)
    expect(contrastRatio('#6B3E26', '#6b3e26')).toBeCloseTo(1)
  })

  it('readableOn picks white on dark colors and dark text on light ones', () => {
    expect(readableOn('#1E3A5F')).toBe('#FFFFFF')
    expect(readableOn('#FFE08A')).toBe('#1A1A1A')
  })

  it('themeFromColors gives readable text on light and dark backgrounds', () => {
    for (const [primary, background] of [
      ['#C0392B', '#FFF8F0'],
      ['#F4D35E', '#111827'],
    ] as const) {
      const theme = themeFromColors(primary, background)
      expect(contrastRatio(theme.primary, theme.primaryForeground)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(theme.background, theme.foreground)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(theme.card, theme.foreground)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

/* ───────────── Image checks ───────────── */

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
const WEBP = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0))))
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')

describe('image checks', () => {
  it('recognizes PNG, JPEG and WebP from their first bytes', () => {
    expect(sniffImage(PNG)?.ext).toBe('png')
    expect(sniffImage(JPEG)?.ext).toBe('jpg')
    expect(sniffImage(WEBP)?.ext).toBe('webp')
  })

  it('refuses SVG (it can contain scripts), empty files and other formats', () => {
    expect(() => checkImage(SVG)).toThrow(UploadError)
    expect(() => checkImage(new Uint8Array())).toThrow(UploadError)
    expect(() => checkImage(new TextEncoder().encode('GIF89a......'))).toThrow(UploadError)
  })

  it('refuses images over 2 MB', () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1)
    big.set(PNG)
    expect(() => checkImage(big)).toThrow(/2 Mo/)
  })
})

/* ───────────── Preview links ───────────── */

describe('preview tokens', () => {
  const cafeId = '11111111-1111-4111-8111-111111111111'
  const otherCafeId = '22222222-2222-4222-8222-222222222222'
  const now = Date.UTC(2026, 11, 4, 12)

  it('a fresh token works for its café', () => {
    expect(verifyPreviewToken(createPreviewToken(cafeId, now), cafeId, now)).toBe(true)
  })

  it('never works for another café', () => {
    expect(verifyPreviewToken(createPreviewToken(cafeId, now), otherCafeId, now)).toBe(false)
  })

  it('expires after 24 h', () => {
    const token = createPreviewToken(cafeId, now)
    expect(verifyPreviewToken(token, cafeId, now + (PREVIEW_TOKEN_TTL_SECONDS - 60) * 1000)).toBe(true)
    expect(verifyPreviewToken(token, cafeId, now + (PREVIEW_TOKEN_TTL_SECONDS + 1) * 1000)).toBe(false)
  })

  it('refuses a token whose content was changed (e.g. to another café)', () => {
    const [, signature] = createPreviewToken(cafeId, now).split('.')
    const forged = Buffer.from(JSON.stringify({ c: otherCafeId, e: now / 1000 + 3600 })).toString('base64url')
    expect(verifyPreviewToken(`${forged}.${signature}`, otherCafeId, now)).toBe(false)
  })

  it('refuses garbage', () => {
    for (const bad of [undefined, null, '', 'abc', 'a.b', 'a.b.c', 'x'.repeat(400)]) {
      expect(verifyPreviewToken(bad, cafeId, now)).toBe(false)
    }
  })
})
