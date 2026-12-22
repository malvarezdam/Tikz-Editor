import type { Point } from '@/model/types'

/** Número con como mucho `decimals` decimales, sin ceros sobrantes ni "-0": 1.50 → "1.5", 2.00 → "2". */
export function fmt(v: number, decimals: number): string {
  const r = Number(v.toFixed(decimals))
  return String(r === 0 ? 0 : r)
}

/** Coordenada TikZ: `(x,y)`. */
export function fmtPoint(p: Point, decimals: number): string {
  return `(${fmt(p.x, decimals)},${fmt(p.y, decimals)})`
}

/**
 * Texto del usuario (es LaTeX) listo para ir entre las llaves de un nodo.
 * Fuera de `$...$` escapa `%`, `#` y `&` que no lleven ya una barra delante.
 * Los saltos de línea pasan a ` \\ ` (el nodo necesitará `align=center`). Se quitan los espacios finales.
 */
export function texText(text: string): string {
  const src = text.replace(/\s+$/, '')
  let out = ''
  let math = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (ch === '\\') {
      out += ch + (src[i + 1] ?? '')
      i++
    } else if (ch === '$') {
      math = !math
      out += ch
    } else if (ch === '\n') {
      out += ' \\\\ '
    } else if (!math && (ch === '%' || ch === '#' || ch === '&')) {
      out += '\\' + ch
    } else {
      out += ch
    }
  }
  return out
}
