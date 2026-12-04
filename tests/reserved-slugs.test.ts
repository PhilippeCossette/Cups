/**
 * Guard: cafés live at the root (`/<slug>`, ADR-0001), next to our own pages.
 * Every top-level page in src/routes/ must be a reserved slug, or a café could take
 * that name and its printed QR code would clash with our page.
 *
 * Reads the route folder as files (no database needed). Adding a new top-level page
 * without reserving its name makes this test fail.
 */
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RESERVED_SLUGS } from '#/lib/slug'

const ROUTES = join(resolve(import.meta.dirname, '..'), 'src', 'routes')

/** `connexion.tsx` → `connexion`, `dashboard/` → `dashboard`. Skips `/`, `$slug`, `__root`. */
function topLevelPageNames(): string[] {
  return readdirSync(ROUTES, { withFileTypes: true })
    .map((entry) => (entry.isDirectory() ? entry.name : entry.name.replace(/\.tsx?$/, '')))
    .filter((name) => name !== 'index' && !name.startsWith('$') && !name.startsWith('_'))
    .map((name) => name.split('.')[0]!) // flat routes like `dashboard.index` → `dashboard`
}

describe('reserved slugs', () => {
  it('reserves the name of every top-level page', () => {
    const pages = [...new Set(topLevelPageNames())]
    expect(pages.length).toBeGreaterThan(0)
    const unreserved = pages.filter((name) => !RESERVED_SLUGS.has(name))
    expect(unreserved, 'add these names to RESERVED_SLUGS in src/lib/slug.ts').toEqual([])
  })
})
