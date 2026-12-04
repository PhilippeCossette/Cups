/** The first-name rules used by onboarding (pure, no database). */
import { describe, expect, it } from 'vitest'
import { cleanMemberName, memberNameSchema } from '#/lib/member-name'

describe('memberNameSchema', () => {
  it('tidies spaces', () => {
    expect(memberNameSchema.parse('  Marie   Claire ')).toBe('Marie Claire')
    expect(memberNameSchema.parse('Jean\n\tPaul')).toBe('Jean Paul')
  })

  it('accepts accents, hyphens and apostrophes', () => {
    for (const name of ['Marie-Ève', "D'Arcy", 'Zoë', 'Ngọc Anh', 'François']) {
      expect(memberNameSchema.parse(name)).toBe(name)
    }
  })

  it('refuses empty, too long, and invisible control characters', () => {
    expect(memberNameSchema.safeParse('').success).toBe(false)
    expect(memberNameSchema.safeParse('    ').success).toBe(false)
    expect(memberNameSchema.safeParse('x'.repeat(40)).success).toBe(true)
    expect(memberNameSchema.safeParse('x'.repeat(41)).success).toBe(false)
    expect(memberNameSchema.safeParse('Ma\u0000rie').success).toBe(false)
    expect(memberNameSchema.safeParse('Ma\u200Erie').success).toBe(false) // invisible direction mark
  })

  it('gives French error messages', () => {
    const result = memberNameSchema.safeParse('  ')
    expect(result.error?.issues[0]?.message).toBe('Entre ton prénom.')
  })
})

describe('cleanMemberName', () => {
  it('returns the cleaned name, or null when unusable', () => {
    expect(cleanMemberName(' Léa ')).toBe('Léa')
    expect(cleanMemberName('')).toBeNull()
    expect(cleanMemberName(null)).toBeNull()
    expect(cleanMemberName(undefined)).toBeNull()
  })
})
