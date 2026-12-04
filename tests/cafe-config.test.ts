/** Pure tests (no database): theme validation, CSS variables, layout, fonts. */
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LAYOUT,
  DEFAULT_THEME,
  googleFontsHref,
  parseCopy,
  parseLayout,
  parseTheme,
  themeSchema,
  themeToCss,
  themeToCssVars,
} from '#/lib/cafe-config'

const validTheme = {
  primary: '#B3202A',
  primaryForeground: '#FFFFFF',
  background: '#FBF6F1',
  foreground: '#2A1A17',
  card: '#FFFFFF',
  radius: '1rem',
  fontHeading: 'Fraunces',
  fontBody: 'Inter',
}

describe('theme validation', () => {
  it('accepts a valid theme as is', () => {
    expect(parseTheme(validTheme)).toEqual(validTheme)
    expect(themeSchema.safeParse(validTheme).success).toBe(true)
  })

  it('accepts oklch colors', () => {
    expect(parseTheme({ ...validTheme, primary: 'oklch(0.55 0.2 27)' }).primary).toBe(
      'oklch(0.55 0.2 27)',
    )
  })

  it.each([
    'red; background:url(https://evil.example)',
    '#fff;}body{display:none',
    'url(javascript:alert(1))',
    'var(--primary)',
    'expression(alert(1))',
    '',
    42,
    null,
  ])('rejects a dangerous or invalid color: %j', (bad) => {
    expect(themeSchema.safeParse({ ...validTheme, primary: bad }).success).toBe(false)
    // Reading falls back to the default for that field only.
    const theme = parseTheme({ ...validTheme, primary: bad })
    expect(theme.primary).toBe(DEFAULT_THEME.primary)
    expect(theme.background).toBe(validTheme.background)
  })

  it('falls back to the default font when a font is not on the allowlist', () => {
    expect(parseTheme({ ...validTheme, fontHeading: 'Comic Sans MS' }).fontHeading).toBe(
      DEFAULT_THEME.fontHeading,
    )
  })

  it('returns the full default theme for garbage input', () => {
    expect(parseTheme(null)).toEqual(DEFAULT_THEME)
    expect(parseTheme('nope')).toEqual(DEFAULT_THEME)
  })
})

describe('themeToCssVars', () => {
  const vars = themeToCssVars(validTheme)

  it('sets the stored colors on the shadcn variables', () => {
    expect(vars['--primary']).toBe('#B3202A')
    expect(vars['--primary-foreground']).toBe('#FFFFFF')
    expect(vars['--background']).toBe('#FBF6F1')
    expect(vars['--card']).toBe('#FFFFFF')
    expect(vars['--radius']).toBe('1rem')
  })

  it('derives the variables we do not store from the stored colors', () => {
    expect(vars['--card-foreground']).toBe('#2A1A17')
    expect(vars['--muted-foreground']).toBe('color-mix(in oklab, #2A1A17 62%, #FBF6F1)')
    expect(vars['--border']).toBe('color-mix(in oklab, #2A1A17 12%, #FBF6F1)')
    expect(vars['--ring']).toBe('color-mix(in oklab, #B3202A 50%, #FBF6F1)')
  })

  it('outputs font stacks with fallbacks', () => {
    expect(vars['--font-heading']).toBe('"Fraunces", ui-serif, Georgia, serif')
    expect(vars['--font-body']).toBe('"Inter", ui-sans-serif, system-ui, sans-serif')
  })

  it('never writes an unsafe value, even if handed one directly', () => {
    const unsafe = themeToCssVars({ ...validTheme, primary: 'red;}body{display:none' })
    expect(Object.values(unsafe).join(' ')).not.toContain('display:none')
    expect(unsafe['--primary']).toBe(DEFAULT_THEME.primary)
  })
})

describe('themeToCss', () => {
  it('writes one :root rule with every variable', () => {
    const css = themeToCss(validTheme)
    expect(css.startsWith(':root{')).toBe(true)
    expect(css.endsWith('}')).toBe(true)
    expect(css).toContain('--primary:#B3202A')
    expect(css).toContain('--font-heading:"Fraunces", ui-serif, Georgia, serif')
    expect(css).toContain('--radius:1rem')
  })

  it('can never close the rule or the <style> tag early', () => {
    const css = themeToCss({
      ...validTheme,
      primary: '#fff}</style><script>alert(1)</script>',
      radius: '1rem;}body{display:none',
      fontHeading: 'x</style>',
    })
    expect(css).not.toContain('<')
    expect(css).not.toContain('display:none')
    expect(css.indexOf('}')).toBe(css.length - 1) // the only `}` is the closing one
  })
})

describe('layout, copy and fonts', () => {
  it('keeps the café order, drops unknown sections and duplicates (old { type } shape too)', () => {
    expect(
      parseLayout([{ type: 'news' }, { type: 'bogus' }, { type: 'hero' }, { type: 'news' }]),
    ).toEqual([
      { id: 'news', type: 'news', variant: 'list' },
      { id: 'hero', type: 'hero', variant: 'centered' },
    ])
  })

  it('falls back to the default layout when nothing valid is left', () => {
    expect(parseLayout('nope')).toEqual(DEFAULT_LAYOUT)
    expect(parseLayout([{ type: 'bogus' }])).toEqual(DEFAULT_LAYOUT)
  })

  it('falls back per field for copy', () => {
    expect(parseCopy({ clubName: 'Le Club Sacré Cœur', pointsWord: '' })).toEqual({
      clubName: 'Le Club Sacré Cœur',
      pointsWord: 'points',
      welcome: '',
    })
  })

  it('builds one Google Fonts URL, only for allowed fonts, without duplicates', () => {
    expect(googleFontsHref(['Fraunces', 'Inter', 'Inter', 'Evil Font'])).toBe(
      'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400..700&family=Inter:wght@400..700&display=swap',
    )
    expect(googleFontsHref(['Evil Font'])).toBeNull()
  })
})
