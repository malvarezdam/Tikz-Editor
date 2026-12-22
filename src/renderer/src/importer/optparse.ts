import type { Opt } from './ast'
import { clean, scanTop, splitTop, unbrace, type Cursor } from './lexer'

/** Lista de opciones (sin los corchetes): `red, line width=2pt, s/.style={draw, fill=blue}`. */
export function parseOpts(src: string): Opt[] {
  const out: Opt[] = []
  for (const item of splitTop(src, ',')) {
    const t = clean(item)
    if (t === '') continue
    const eq = scanTop(t, 0, (i) => t[i] === '=')
    const key = t.slice(0, eq).trim().replace(/\s+/g, ' ')
    out.push({ key, value: eq < t.length ? unbrace(t.slice(eq + 1)) : null })
  }
  return out
}

/** `[…]` siguiente, o [] si no hay. Admite varios seguidos. */
export function readOpts(c: Cursor): Opt[] {
  const out: Opt[] = []
  for (let g = c.group('['); g !== null; g = c.group('[')) out.push(...parseOpts(g))
  return out
}

/** Último valor de `key` (en TikZ gana el último). undefined = no está; null = está sin valor. */
export function optValue(opts: Opt[], key: string): string | null | undefined {
  return opts.filter((o) => o.key === key).pop()?.value
}
