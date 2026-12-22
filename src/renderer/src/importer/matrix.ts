import type { Point } from '@/model/types'

/** Transformación afín: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export interface Mat {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}

export const IDENTITY: Mat = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }

/** `m` seguida (por dentro) de `n`, como al añadir una opción de TikZ. */
export function mul(m: Mat, n: Mat): Mat {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f
  }
}

export function shiftMat(x: number, y: number): Mat {
  return { ...IDENTITY, e: x, f: y }
}

export function scaleMat(x: number, y: number): Mat {
  return { ...IDENTITY, a: x, d: y }
}

export function rotateMat(deg: number): Mat {
  const t = (deg * Math.PI) / 180
  const [c, s] = [Math.cos(t), Math.sin(t)]
  return { a: c, b: s, c: -s, d: c, e: 0, f: 0 }
}

export function apply(m: Mat, p: Point): Point {
  return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }
}

/** Un vector: sin la traslación. */
export function applyVec(m: Mat, p: Point): Point {
  return { x: m.a * p.x + m.c * p.y, y: m.b * p.x + m.d * p.y }
}

export function invert(m: Mat): Mat | null {
  const det = m.a * m.d - m.b * m.c
  if (Math.abs(det) < 1e-12) return null
  const [a, b, c, d] = [m.d / det, -m.b / det, -m.c / det, m.a / det]
  return { a, b, c, d, e: -(a * m.e + c * m.f), f: -(b * m.e + d * m.f) }
}

const EPS = 1e-6

/** Escalas y giro (grados) de una transformación que conserva los ángulos rectos de los ejes; si no, null. */
export function parts(m: Mat): { sx: number; sy: number; rot: number; flip: boolean } | null {
  const sx = Math.hypot(m.a, m.b)
  const sy = Math.hypot(m.c, m.d)
  if (sx < EPS || sy < EPS || Math.abs(m.a * m.c + m.b * m.d) > EPS * sx * sy) return null
  return { sx, sy, rot: (Math.atan2(m.b, m.a) * 180) / Math.PI, flip: m.a * m.d - m.b * m.c < 0 }
}
