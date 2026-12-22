import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { findSymbols, SYMBOL_GROUPS } from '@/symbols/library'
import { EN } from './en'
import { setLang, tr } from './i18n'

afterEach(() => setLang('es'))

/** Claves escritas en el código: `tr('…')`. */
function keys(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return keys(path)
    if (!/\.tsx?$/.test(e.name) || /\.test\./.test(e.name)) return []
    const code = readFileSync(path, 'utf8')
    return [...code.matchAll(/\btr\(\s*(?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/g)].map((m) =>
      (m[1] ?? m[2]).replace(/\\(.)/g, '$1')
    )
  })
}
const holes = (s: string): string[] => (s.match(/\{\d\}/g) ?? []).sort()

describe('idiomas', () => {
  it('todos los textos tienen versión inglesa', () => {
    const all = keys('src')
    expect(all.length).toBeGreaterThan(400)
    expect(all.filter((k) => !(k in EN))).toEqual([])
  })

  it('los datos van en los dos idiomas', () => {
    expect(Object.entries(EN).filter(([es, en]) => String(holes(es)) !== String(holes(en)))).toEqual([])
  })

  it('traduce y rellena', () => {
    expect(tr('Falta {0}.', 'x')).toBe('Falta x.')
    setLang('en')
    expect(tr('Falta {0}.', 'x')).toBe('Missing x.')
    expect(tr('Falta \\end{{0}}.', 'scope')).toBe('Missing \\end{scope}.')
  })

  it('los símbolos se encuentran en los dos idiomas', () => {
    const same = ['Buffer', 'Motor']
    const names = SYMBOL_GROUPS.flatMap((g) => [g.name, ...g.items.map((s) => s.name)])
    expect(names.filter((n) => !(n in EN) && !same.includes(n) && !/^[A-Z]+$/.test(n))).toEqual([])
    const ids = (q: string): string[] => findSymbols(q).flatMap((g) => g.items.map((s) => s.id))
    expect(ids('capacitor')).toContain('condensador')
    expect(ids('muelle')).toEqual(ids('spring'))
  })
})
