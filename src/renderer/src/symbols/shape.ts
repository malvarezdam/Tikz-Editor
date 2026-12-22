// Trazos de un símbolo. Una sola descripción sirve para el lienzo, la galería y el código TikZ.
import type { Point } from '@/model/types'

/**
 * Trazos en cm, con el (0,0) en el centro y el eje y hacia arriba. Órdenes separadas por espacios:
 * `M x y` mover · `L x y` recta · `C x1 y1 x2 y2 x y` curva · `A inicio fin r` arco (grados) desde el punto actual ·
 * `O x y r` círculo · `R x1 y1 x2 y2` rectángulo · `Z` cerrar.
 */
export type Strokes = string

interface Op {
  c: string
  n: number[]
}

const ARGS: Record<string, number> = { M: 2, L: 2, C: 6, A: 3, O: 3, R: 4, Z: 0 }

export function readStrokes(src: Strokes): Op[] {
  const out: Op[] = []
  for (const m of src.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const n = m[2].trim() === '' ? [] : m[2].trim().split(/\s+/).map(Number)
    if (ARGS[m[1]] !== n.length || n.some((v) => !Number.isFinite(v))) throw new Error(`Trazo no válido: ${m[0]}`)
    out.push({ c: m[1], n })
  }
  return out
}

/** Tramo ya sin arcos ni círculos: se puede estirar, reflejar y girar moviendo sus puntos. */
export interface Piece {
  c: 'M' | 'L' | 'C' | 'Z'
  p: Point[]
}

/** Arco como curvas de Bézier de hasta 90°. */
function arc(c: Point, r: number, start: number, end: number): Piece[] {
  const n = Math.max(1, Math.ceil(Math.abs(end - start) / 90 - 1e-9))
  const step = ((end - start) / n / 180) * Math.PI
  const k = (4 / 3) * Math.tan(step / 4) * r
  return Array.from({ length: n }, (_, i): Piece => {
    const a = (start / 180) * Math.PI + i * step
    const b = a + step
    const p = { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }
    const q = { x: c.x + r * Math.cos(b), y: c.y + r * Math.sin(b) }
    return {
      c: 'C',
      p: [
        { x: p.x - k * Math.sin(a), y: p.y + k * Math.cos(a) },
        { x: q.x + k * Math.sin(b), y: q.y - k * Math.cos(b) },
        q
      ]
    }
  })
}

export function pieces(src: Strokes): Piece[] {
  const out: Piece[] = []
  let cur: Point = { x: 0, y: 0 }
  for (const { c, n } of readStrokes(src)) {
    if (c === 'O') {
      out.push({ c: 'M', p: [{ x: n[0] + n[2], y: n[1] }] }, ...arc({ x: n[0], y: n[1] }, n[2], 0, 360), {
        c: 'Z',
        p: []
      })
    } else if (c === 'R') {
      const [x, y, z, w] = n
      out.push({ c: 'M', p: [{ x, y }] })
      for (const p of [
        { x: z, y },
        { x: z, y: w },
        { x, y: w }
      ])
        out.push({ c: 'L', p: [p] })
      out.push({ c: 'Z', p: [] })
    } else if (c === 'A') {
      const t = (n[0] / 180) * Math.PI
      const arcs = arc({ x: cur.x - n[2] * Math.cos(t), y: cur.y - n[2] * Math.sin(t) }, n[2], n[0], n[1])
      out.push(...arcs)
      cur = arcs[arcs.length - 1].p[2]
    } else {
      const p: Point[] = []
      for (let i = 0; i < n.length; i += 2) p.push({ x: n[i], y: n[i + 1] })
      out.push({ c: c as Piece['c'], p })
      if (p.length > 0) cur = p[p.length - 1]
    }
  }
  return out
}

/** Atributo `d` de SVG, llevando cada punto a la pantalla con `at`. */
export function svgPath(src: Strokes, at: (p: Point) => Point): string {
  const num = (v: number): string => String(Number(v.toFixed(3)))
  return pieces(src)
    .map(
      ({ c, p }) =>
        c +
        p
          .map(at)
          .map((q) => `${num(q.x)} ${num(q.y)}`)
          .join(' ')
    )
    .join('')
}

/** Número corto: `.5`, `-.25`. */
const tikzNum = (v: number): string => String(Number(v.toFixed(3)) + 0).replace(/^(-?)0\./, '$1.')

export const tikzPoint = (x: number, y: number): string => `(${tikzNum(x)},${tikzNum(y)})`

/** Camino de TikZ. */
export function tikzPath(src: Strokes): string {
  const num = tikzNum
  const pt = tikzPoint
  return readStrokes(src)
    .map(({ c, n }) => {
      if (c === 'M') return pt(n[0], n[1])
      if (c === 'L') return `-- ${pt(n[0], n[1])}`
      if (c === 'C') return `.. controls ${pt(n[0], n[1])} and ${pt(n[2], n[3])} .. ${pt(n[4], n[5])}`
      if (c === 'A') return `arc (${num(n[0])}:${num(n[1])}:${num(n[2])})`
      if (c === 'O') return `${pt(n[0], n[1])} circle (${num(n[2])})`
      if (c === 'R') return `${pt(n[0], n[1])} rectangle ${pt(n[2], n[3])}`
      return '-- cycle'
    })
    .join(' ')
}
