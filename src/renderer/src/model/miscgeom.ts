// Geometría pura de arcos, puntos y rejillas. No importa nada en tiempo de ejecución (geom.ts depende de este archivo).
import type { ArcElement, DotElement, GridElement, Point } from './types'
import type { Box } from './geom'

/** Tramos rectos con que se aproxima un arco para seleccionarlo y medir su caja. */
export const ARC_SAMPLES = 48

/** 1 cm = 28.4528 pt (igual que PT_PER_CM de canvas/viewport; aquí para no importar el lienzo). */
const PT_PER_CM = 28.4528

/** Rejillas con más líneas que esto por eje no se dibujan ni se seleccionan por sus líneas (paso demasiado fino). */
export const MAX_GRID_LINES = 500

/** Punto a distancia `r` de `c` en el ángulo `deg` (grados, 0° = derecha, antihorario). */
export function polar(c: Point, r: number, deg: number): Point {
  const a = (deg * Math.PI) / 180
  return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }
}

/** `n + 1` puntos del arco, del ángulo `start` al `end`. */
export function arcPoints(el: ArcElement, n = ARC_SAMPLES): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => polar(el.center, el.r, el.start + ((el.end - el.start) * i) / n))
}

/** Contorno del arco: sus puntos y, si es un sector, también el centro (al principio). */
export function arcOutline(el: ArcElement): Point[] {
  const pts = arcPoints(el)
  return el.sector ? [el.center, ...pts] : pts
}

/** Tiradores del arco: [punto inicial, punto final]. */
export function arcVertices(el: ArcElement): Point[] {
  return [polar(el.center, el.r, el.start), polar(el.center, el.r, el.end)]
}

/**
 * Lleva el extremo `i` (0 = inicio, 1 = fin) hacia `p` (MUTA: úsalo dentro de una recipe): cambia solo su ángulo,
 * redondeado a múltiplos de `stepDeg` grados, y deja el arco antihorario de hasta una vuelta (inicio < fin ≤ inicio + 360).
 * `p` en el centro o índice fuera de rango: no hace nada.
 */
export function setArcVertex(el: ArcElement, i: number, p: Point, stepDeg = 1): void {
  const dx = p.x - el.center.x
  const dy = p.y - el.center.y
  if ((dx === 0 && dy === 0) || (i !== 0 && i !== 1)) return
  // `+ 0` convierte -0 en 0.
  const a = Math.round((Math.atan2(dy, dx) * 180) / Math.PI / stepDeg) * stepDeg + 0
  if (i === 0) {
    let s = a
    while (s >= el.end) s -= 360
    while (el.end - s > 360) s += 360
    el.start = s
  } else {
    let e = a
    while (e <= el.start) e += 360
    while (e - el.start > 360) e -= 360
    el.end = e
  }
}

/** Radio del punto en cm. */
export function dotRadius(el: DotElement): number {
  return el.size / PT_PER_CM
}

/** Caja de la rejilla. */
export function gridBox(el: { center: Point; w: number; h: number }): Box {
  return {
    minX: el.center.x - el.w / 2,
    minY: el.center.y - el.h / 2,
    maxX: el.center.x + el.w / 2,
    maxY: el.center.y + el.h / 2
  }
}

/** Múltiplos de `step` entre `min` y `max` (incluidos, con margen de 1e-9). Demasiados: []. */
function multiples(min: number, max: number, step: number): number[] {
  const first = Math.ceil(min / step - 1e-9)
  const last = Math.floor(max / step + 1e-9)
  if (last - first + 1 > MAX_GRID_LINES) return []
  const out: number[] = []
  for (let k = first; k <= last; k++) out.push(Number((k * step).toFixed(6)))
  return out
}

/**
 * Posiciones de las líneas de la rejilla, como las dibuja TikZ: en los múltiplos de `step` (contados desde el
 * origen, no desde la esquina) que caen dentro de la caja. xs = líneas verticales, ys = horizontales.
 */
export function gridLines(el: GridElement): { xs: number[]; ys: number[] } {
  const b = gridBox(el)
  return { xs: multiples(b.minX, b.maxX, el.step), ys: multiples(b.minY, b.maxY, el.step) }
}

/** Distancia de `p` a la línea de rejilla más cercana; fuera de la caja (o sin líneas): Infinity. */
export function distToGrid(p: Point, el: GridElement): number {
  const b = gridBox(el)
  if (p.x < b.minX || p.x > b.maxX || p.y < b.minY || p.y > b.maxY) return Infinity
  const { xs, ys } = gridLines(el)
  let d = Infinity
  for (const x of xs) d = Math.min(d, Math.abs(p.x - x))
  for (const y of ys) d = Math.min(d, Math.abs(p.y - y))
  return d
}
