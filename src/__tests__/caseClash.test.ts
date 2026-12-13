// macOS disks ignore letter case: two modules whose paths differ only by case (Foo.tsx and foo.ts) resolve to the
// same file there, so an import picks the wrong one and the app shows a blank page, while Linux CI passes.
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')
const MODULE = /\.(ts|tsx|js|jsx|mjs)$/

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (MODULE.test(name)) out.push(relative(ROOT, p))
  }
  return out
}

describe('source files', () => {
  it('have no two modules whose import paths differ only by letter case', () => {
    const seen = new Map<string, string>()
    const clashes: string[] = []
    for (const f of walk(ROOT, [])) {
      const key = f.replace(MODULE, '').toLowerCase()
      const other = seen.get(key)
      if (other && other.replace(MODULE, '') !== f.replace(MODULE, '')) clashes.push(`${other} ↔ ${f}`)
      seen.set(key, f)
    }
    expect(clashes).toEqual([])
  })
})
