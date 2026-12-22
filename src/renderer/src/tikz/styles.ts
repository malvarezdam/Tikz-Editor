import type { ElementCode } from './nodes'

/** Mínimo de opciones para que valga la pena un estilo con nombre (`[s1]` en vez de `[thick]` no ahorra nada). */
export const MIN_STYLE_OPTS = 2
/** Mínimo de elementos que deben repetir la misma lista de opciones. */
export const MIN_STYLE_USES = 2

export interface SharedStyles {
  /** Definiciones `s1/.style={draw, fill=blue!20}` en orden de aparición. */
  defs: string[]
  /** Para cada código (mismo índice), el nombre de su estilo o undefined. */
  names: (string | undefined)[]
}

/**
 * Busca listas de opciones de estilo idénticas (mismo orden) que se repiten en ≥ MIN_STYLE_USES códigos
 * y tienen ≥ MIN_STYLE_OPTS opciones. Les da nombres s1, s2… por orden de primera aparición.
 */
export function sharedStyles(codes: ElementCode[]): SharedStyles {
  const keys = codes.map((c) => (c.style.length >= MIN_STYLE_OPTS ? c.style.join(', ') : ''))
  const count = new Map<string, number>()
  for (const k of keys) if (k) count.set(k, (count.get(k) ?? 0) + 1)

  const nameOf = new Map<string, string>()
  const defs: string[] = []
  const names = keys.map((k) => {
    if (!k || (count.get(k) ?? 0) < MIN_STYLE_USES) return undefined
    let n = nameOf.get(k)
    if (!n) {
      n = `s${nameOf.size + 1}`
      nameOf.set(k, n)
      defs.push(`${n}/.style={${k}}`)
    }
    return n
  })
  return { defs, names }
}
