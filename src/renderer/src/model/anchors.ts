// Dónde empiezan y terminan los conectores, como lo calcula TikZ. Geometría pura: solo usa pathgeom.
import type { ConnectorRoute, Point } from './types'
import { bezierPoint, lerp, rotatePoint } from './pathgeom'

/** Forma de un nodo para calcular su borde. hw/hh = medio ancho y medio alto (cm), antes de girar. */
export interface NodeShape {
  kind: 'rect' | 'ellipse'
  center: Point
  hw: number
  hh: number
  /** Giro en grados (antihorario) alrededor de `center`. Ausente o 0: sin giro. */
  rot?: number
}

/** Recorrido de un conector: polilínea (recto, -|, |-) o Bézier (bend). `label` = punto medio (pos=0.5 de TikZ). */
export type ConnectorGeom =
  { kind: 'poly'; pts: Point[]; label: Point } | { kind: 'bezier'; pts: [Point, Point, Point, Point]; label: Point }

/** Ángulo de bend left/right en TikZ (grados). */
export const BEND_DEG = 30
/** Distancia de los controles de `to[in=…, out=…]` con looseness 1, como fracción de la distancia entre extremos. */
export const LOOSENESS_K = 0.3915
/** Por debajo de esta diferencia (cm) en x o en y, -| y |- se dibujan rectos. */
const EPS = 1e-6

function dir(deg: number): Point {
  const r = (deg * Math.PI) / 180
  return { x: Math.cos(r), y: Math.sin(r) }
}

/** Punto del borde de `s` en la semirrecta que va del centro hacia `toward`. Si `toward` es el centro: el centro. */
export function borderPoint(s: NodeShape, toward: Point): Point {
  // Forma girada: se calcula sin giro con `toward` girado al revés, y el resultado se vuelve a girar.
  if (s.rot) return rotatePoint(borderPoint({ ...s, rot: 0 }, rotatePoint(toward, s.center, -s.rot)), s.center, s.rot)
  const dx = toward.x - s.center.x
  const dy = toward.y - s.center.y
  if (dx === 0 && dy === 0) return { x: s.center.x, y: s.center.y }
  let t: number
  if (s.kind === 'rect') {
    t = Math.min(dx === 0 ? Infinity : s.hw / Math.abs(dx), dy === 0 ? Infinity : s.hh / Math.abs(dy))
  } else {
    t = 1 / Math.sqrt((dx / s.hw) ** 2 + (dy / s.hh) ** 2)
  }
  return { x: s.center.x + t * dx, y: s.center.y + t * dy }
}

/** Punto del borde en la dirección `deg` (0° = este, antihorario). Es el ancla `(n1.deg)` de TikZ. */
export function borderAt(s: NodeShape, deg: number): Point {
  const d = dir(deg)
  return borderPoint(s, { x: s.center.x + d.x, y: s.center.y + d.y })
}

function straight(a: NodeShape, b: NodeShape): ConnectorGeom {
  const pa = borderPoint(a, b.center)
  const pb = borderPoint(b, a.center)
  return { kind: 'poly', pts: [pa, pb], label: lerp(pa, pb, 0.5) }
}

/** Recorrido del conector de `a` a `b`. */
export function connectorGeom(a: NodeShape, b: NodeShape, route: ConnectorRoute): ConnectorGeom {
  const dx = b.center.x - a.center.x
  const dy = b.center.y - a.center.y
  if (route === 'straight') return straight(a, b)

  if (route === 'hv' || route === 'vh') {
    // Alineados en x o en y: el codo no existe y TikZ dibuja una recta.
    if (Math.abs(dx) < EPS || Math.abs(dy) < EPS) return straight(a, b)
    const corner = route === 'hv' ? { x: b.center.x, y: a.center.y } : { x: a.center.x, y: b.center.y }
    const pa = borderPoint(a, corner)
    const pb = borderPoint(b, corner)
    return { kind: 'poly', pts: [pa, corner, pb], label: corner }
  }

  // bend left / bend right: sale con ángulo θ ± 30° y llega con θ + 180° ∓ 30°.
  const theta = (Math.atan2(dy, dx) * 180) / Math.PI
  const s = route === 'bend left' ? BEND_DEG : -BEND_DEG
  const outDeg = theta + s
  const inDeg = theta + 180 - s
  const pa = borderAt(a, outDeg)
  const pb = borderAt(b, inDeg)
  const k = LOOSENESS_K * Math.hypot(pb.x - pa.x, pb.y - pa.y)
  const dOut = dir(outDeg)
  const dIn = dir(inDeg)
  const c1 = { x: pa.x + k * dOut.x, y: pa.y + k * dOut.y }
  const c2 = { x: pb.x + k * dIn.x, y: pb.y + k * dIn.y }
  return { kind: 'bezier', pts: [pa, c1, c2, pb], label: bezierPoint(pa, c1, c2, pb, 0.5) }
}
