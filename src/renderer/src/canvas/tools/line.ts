import type { Point } from '@/model/types'

/** Resultado de un clic con la herramienta línea: seguir añadiendo puntos o terminar. */
export type LineStep = { kind: 'continue'; points: Point[] } | { kind: 'finish'; points: Point[]; closed: boolean }

function same(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9
}

/**
 * Clic (al soltar) en `p` con `points` ya puestos.
 * - Sin puntos: empieza con `p`.
 * - `p` igual al último punto (p. ej. el segundo clic de un doble clic): se ignora.
 * - Con ≥ 3 puntos y `p` a ≤ `closeTol` cm del primero: termina como polígono cerrado.
 * - Si no: añade `p`.
 */
export function lineClick(points: Point[], p: Point, closeTol: number): LineStep {
  if (points.length === 0) return { kind: 'continue', points: [p] }
  if (same(points[points.length - 1], p)) return { kind: 'continue', points }
  const first = points[0]
  if (points.length >= 3 && Math.hypot(p.x - first.x, p.y - first.y) <= closeTol) {
    return { kind: 'finish', points, closed: true }
  }
  return { kind: 'continue', points: [...points, p] }
}

/** Terminar sin cerrar (doble clic o Enter): con ≥ 2 puntos devuelve la línea; si no, null. */
export function lineFinish(points: Point[]): Point[] | null {
  return points.length >= 2 ? points : null
}
