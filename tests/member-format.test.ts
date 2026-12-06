/** How the customer app shows a member: their initial and "Membre depuis…". Pure. */
import { describe, expect, it } from 'vitest'
import { memberInitial, memberSinceLabel } from '#/lib/member-format'

describe('memberInitial', () => {
  it('is the first letter of the first name, in capitals', () => {
    expect(memberInitial('élodie', '+18195550101')).toBe('É')
    expect(memberInitial('  Marc ', '+18195550101')).toBe('M')
  })

  it('falls back to the last digit of the phone when there is no name yet', () => {
    expect(memberInitial(null, '+18195550107')).toBe('7')
  })
})

describe('memberSinceLabel', () => {
  it('says the month and year, in French, in Québec time', () => {
    expect(memberSinceLabel('2026-12-04T15:00:00Z')).toBe('Membre depuis décembre 2026')
    // 1 a.m. UTC on Jan 1 is still Dec 31 in Québec.
    expect(memberSinceLabel('2027-01-01T01:00:00Z')).toBe('Membre depuis décembre 2026')
  })

  it('says nothing when we do not know', () => {
    expect(memberSinceLabel(null)).toBeNull()
    expect(memberSinceLabel('pas une date')).toBeNull()
  })
})
