/**
 * 🔒 Guard: only src/server/db/tenant.ts may import the raw `db` client.
 * Everything else in src/ must go through forCafe(cafeId).
 *
 * This reads the source files as text (it doesn't need a database), resolves every
 * import path, and fails if one points at src/server/db/index.ts.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')
const RAW_DB = join(SRC, 'server', 'db', 'index')

/** Files allowed to import the raw client (paths relative to the project root). */
const ALLOWED = new Set([['src', 'server', 'db', 'tenant.ts'].join(sep)])

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return listSourceFiles(full)
    return /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) ? [full] : []
  })
}

/** Turns an import specifier into an absolute path without extension or trailing /index. */
function resolveImport(fromFile: string, spec: string): string | null {
  let target: string
  if (spec.startsWith('.')) target = resolve(dirname(fromFile), spec)
  else if (spec.startsWith('#/') || spec.startsWith('@/')) target = join(SRC, spec.slice(2))
  else return null // a package from node_modules
  return target.replace(/\.(ts|tsx|js|jsx|mjs)$/, '').replace(/[\\/]index$/, '')
}

// Catches: import x from '...', export ... from '...', import '...', import('...')
const IMPORT_RE = /(?:from\s+|import\s*\(?\s*)['"]([^'"]+)['"]/g

describe('raw db client', () => {
  it('is imported only by src/server/db/tenant.ts', () => {
    const rawDb = RAW_DB.replace(/[\\/]index$/, '')
    const offenders: string[] = []

    for (const file of listSourceFiles(SRC)) {
      const rel = relative(ROOT, file)
      if (ALLOWED.has(rel)) continue
      const code = readFileSync(file, 'utf8')
      for (const match of code.matchAll(IMPORT_RE)) {
        const spec = match[1]
        if (spec && resolveImport(file, spec) === rawDb) offenders.push(`${rel} → '${spec}'`)
      }
    }

    expect(offenders, 'Use forCafe(cafeId) from src/server/db/tenant.ts instead').toEqual([])
  })
})
