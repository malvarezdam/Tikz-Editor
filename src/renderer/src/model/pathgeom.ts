// Geometría pura de líneas y curvas. No importa nada en tiempo de ejecución (geom.ts depende de este archivo).
import type { CurveElement, LineElement, Point } from './types'
import type { Box } from './geom'

/** Tramos rectos con que se aproxima una curva para seleccionarla y medir su caja. */
export const CURVE_SAMPLES = 32

export function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

/** Punto de la Bézier cúbica p0..p3 en t ∈ [0, 1]. */
export function bezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y }
}

/** `n + 1` puntos de la Bézier, de t = 0 a t = 1. */
export function sampleBezier(p0: Point, p1: Point, p2: Point, p3: Point, n = CURVE_SAMPLES): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => bezierPoint(p0, p1, p2, p3, i / n))
}

/** Distancia de `p` al segmento a-b. */
export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Distancia de `p` a la polilínea (con el tramo de cierre si `closed`). Sin puntos: Infinity. */
export function distToPolyline(p: Point, pts: Point[], closed: boolean): number {
  if (pts.length === 0) return Infinity
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y)
  let d = Infinity
  for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, distToSegment(p, pts[i], pts[i + 1]))
  if (closed) d = Math.min(d, distToSegment(p, pts[pts.length - 1], pts[0]))
  return d
}

/** ¿`p` está dentro del polígono `pts`? (regla par-impar). */
export function pointInPolygon(p: Point, pts: Point[]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Caja que contiene los puntos. Sin puntos: caja vacía en el origen. */
export function pointsBox(pts: Point[]): Box {
  if (pts.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  return {
    minX: Math.min(...pts.map((p) => p.x)),
    minY: Math.min(...pts.map((p) => p.y)),
    maxX: Math.max(...pts.map((p) => p.x)),
    maxY: Math.max(...pts.map((p) => p.y))
  }
}

/** `p` girado `deg` grados (antihorario) alrededor de `c`. */
export function rotatePoint(p: Point, c: Point, deg: number): Point {
  if (deg === 0) return { x: p.x, y: p.y }
  const a = (deg * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }
}

/** Puntos de la curva muestreada. */
export function curvePoints(el: CurveElement): Point[] {
  return sampleBezier(el.from, el.c1, el.c2, el.to)
}

/** Puntos que se pueden arrastrar: línea → sus vértices; curva → [from, c1, c2, to]. */
export function vertices(el: LineElement | CurveElement): Point[] {
  return el.type === 'line' ? el.points : [el.from, el.c1, el.c2, el.to]
}

/** Mueve el vértice `i` a `p` (MUTA: úsalo dentro de una recipe). Índice fuera de rango: no hace nada. */
export function setVertex(el: LineElement | CurveElement, i: number, p: Point): void {
  const q = { x: p.x, y: p.y }
  if (el.type === 'line') {
    if (i >= 0 && i < el.points.length) el.points[i] = q
  } else if (i === 0) el.from = q
  else if (i === 1) el.c1 = q
  else if (i === 2) el.c2 = q
  else if (i === 3) el.to = q
}

/** Dónde va la etiqueta: línea → mitad del primer tramo; curva → punto t = 0.5. */
export function labelPoint(el: LineElement | CurveElement): Point {
  if (el.type === 'line') return lerp(el.points[0], el.points[1], 0.5)
  return bezierPoint(el.from, el.c1, el.c2, el.to, 0.5)
}
