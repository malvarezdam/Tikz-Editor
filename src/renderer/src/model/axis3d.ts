// Ejes 3D de pgfplots: proyección, caras y aristas del cubo, y dónde van marcas y etiquetas. Lógica pura.
// Comprobado con LaTeX: el cubo se proyecta según `view={az}{el}` y se estira hasta llenar la caja w × h.
import type { Axis3DElement, Point } from './types'
import { constValue } from '@/math/expr'
import { tickSet, type TickSet } from './axis'

export type Dir = 'x' | 'y' | 'z'
export const DIRS: Dir[] = ['x', 'y', 'z']

/** Límites de cada eje. */
export type Limits3 = Record<Dir, [number, number]>

export function limits3(el: Pick<Axis3DElement, 'xMin' | 'xMax' | 'yMin' | 'yMax' | 'zMin' | 'zMax'>): Limits3 | null {
  const v = [el.xMin, el.xMax, el.yMin, el.yMax, el.zMin, el.zMax].map(constValue)
  if (v.includes(null)) return null
  const [x0, x1, y0, y1, z0, z1] = v as number[]
  if (x1 <= x0 || y1 <= y0 || z1 <= z0) return null
  return { x: [x0, x1], y: [y0, y1], z: [z0, z1] }
}

/** Vértice o punto del cubo: cada coordenada de 0 a 1. */
export type Corner = Record<Dir, number>

export interface View {
  /** Lado del cubo en cada dirección, proyectado (cm). */
  u: Record<Dir, Point>
  /** Dónde cae el vértice (0,0,0), en cm desde la esquina inferior izquierda de la caja. */
  o: Point
  /** Cuál de las dos caras de cada dirección (0 o 1) mira hacia quien observa. */
  front: Record<Dir, 0 | 1>
}

export function viewOf(el: Pick<Axis3DElement, 'az' | 'el' | 'w' | 'h'>): View {
  const [a, e] = [(el.az * Math.PI) / 180, (el.el * Math.PI) / 180]
  /** Sin restos de coma flotante: en una vista de frente, un lado mide 0 justo. */
  const r = (v: number): number => (Math.abs(v) < 1e-9 ? 0 : v)
  const [ca, sa, ce, se] = [r(Math.cos(a)), r(Math.sin(a)), r(Math.cos(e)), r(Math.sin(e))]
  const raw: Record<Dir, Point> = { x: { x: ca, y: -se * sa }, y: { x: sa, y: se * ca }, z: { x: 0, y: ce } }
  const sum = (k: 'x' | 'y', f: (v: number) => number): number => DIRS.reduce((s, d) => s + f(raw[d][k]), 0)
  const kx = el.w / sum('x', Math.abs)
  const ky = el.h / sum('y', Math.abs)
  const scale = (p: Point): Point => ({ x: r(p.x * kx), y: r(p.y * ky) })
  const neg = (v: number): number => Math.min(v, 0)
  return {
    u: { x: scale(raw.x), y: scale(raw.y), z: scale(raw.z) },
    o: { x: -sum('x', neg) * kx, y: -sum('y', neg) * ky },
    // La mirada va en la dirección (-sin a cos e, cos a cos e, -sin e).
    front: { x: r(-sa * ce) > 0 ? 0 : 1, y: r(ca * ce) > 0 ? 0 : 1, z: -se > 0 ? 0 : 1 }
  }
}

/** Punto del cubo en cm desde la esquina de la caja. */
export function cubeCm(v: View, c: Corner): Point {
  return {
    x: v.o.x + c.x * v.u.x.x + c.y * v.u.y.x + c.z * v.u.z.x,
    y: v.o.y + c.x * v.u.x.y + c.y * v.u.y.y + c.z * v.u.z.y
  }
}

/** De unidades de los ejes a cm desde la esquina de la caja. */
export function toCm3(el: Axis3DElement, l: Limits3): (x: number, y: number, z: number) => Point {
  const v = viewOf(el)
  const f = (d: Dir, n: number): number => (n - l[d][0]) / (l[d][1] - l[d][0])
  return (x, y, z) => cubeCm(v, { x: f('x', x), y: f('y', y), z: f('z', z) })
}

const others = (d: Dir): [Dir, Dir] => (d === 'x' ? ['y', 'z'] : d === 'y' ? ['x', 'z'] : ['x', 'y'])

/** Arista del cubo en la dirección `dir`; las otras dos coordenadas son las de `at`. */
export interface Edge {
  dir: Dir
  at: Corner
}

const EDGES: Edge[] = DIRS.flatMap((dir) => {
  const [a, b] = others(dir)
  return [0, 1].flatMap((i) => [0, 1].map((j) => ({ dir, at: { x: 0, y: 0, z: 0, [a]: i, [b]: j } })))
})

/** Caras de una arista que miran hacia quien observa: 0, 1 o 2. */
function frontFaces(v: View, e: Edge): number {
  return others(e.dir).filter((d) => v.front[d] === e.at[d]).length
}

/** Las aristas que se ven: las de alguna de las tres caras del fondo. */
export function backEdges(v: View): Edge[] {
  return EDGES.filter((e) => frontFaces(v, e) < 2)
}

/** Las tres caras del fondo: la dirección que no cambia y su valor. */
export function backFaces(v: View): { dir: Dir; at: 0 | 1; spans: [Dir, Dir] }[] {
  return DIRS.map((dir) => ({ dir, at: v.front[dir] === 1 ? 0 : 1, spans: others(dir) }))
}

function middle(v: View, e: Edge): Point {
  return cubeCm(v, { ...e.at, [e.dir]: 0.5 })
}

/**
 * Arista que lleva los números de un eje: de las dos del contorno, la de más abajo (x, y) o la de más a la izquierda (z).
 * null si el eje se ve de punta.
 */
export function labelEdge(v: View, dir: Dir): Edge | null {
  if (length(v, dir) < 1e-3) return null
  const [p, q] = EDGES.filter((e) => e.dir === dir && frontFaces(v, e) === 1)
  if (!q) return p ?? null
  const [a, b] = [middle(v, p), middle(v, q)]
  // Vistas de frente: en caso de empate, la de la izquierda (y) o la de abajo (z).
  const first = dir === 'z' ? a.x - b.x || a.y - b.y : Math.abs(a.y - b.y) > 1e-6 ? a.y - b.y : a.x - b.x
  return first <= 0 ? p : q
}

/** Largo proyectado de un eje, en cm. */
export function length(v: View, dir: Dir): number {
  return Math.hypot(v.u[dir].x, v.u[dir].y)
}

function unit(p: Point): Point {
  const n = Math.hypot(p.x, p.y)
  return n < 1e-6 ? { x: 0, y: 0 } : { x: p.x / n, y: p.y / n }
}

/** Hacia dónde se apartan de una arista sus números: la suma de las direcciones que salen del cubo (cm, y arriba). */
export function outward(v: View, e: Edge): Point {
  const sum = { x: 0, y: 0 }
  for (const d of others(e.dir)) {
    const u = unit(v.u[d])
    const s = e.at[d] === 1 ? 1 : -1
    sum.x += s * u.x
    sum.y += s * u.y
  }
  const n = unit(sum)
  return n.x === 0 && n.y === 0 ? { x: 0, y: -1 } : n
}

/** Con los ejes cruzados: los números de z a la izquierda, los de x abajo a la izquierda y los de y abajo a la derecha. */
export function outwardMiddle(v: View, dir: Dir): Point {
  if (dir === 'z') return { x: -1, y: 0 }
  const o = unit(v.u[dir === 'x' ? 'y' : 'x'])
  const s = o.x > 0 === (dir === 'y') ? 1 : -1
  return unit({ x: s * o.x, y: s * o.y - 1 })
}

/** Marca corta sobre una arista: hacia dentro del cubo en las otras dos direcciones (vectores de largo 1, cm). */
export function inward(v: View, e: Edge): Point[] {
  return others(e.dir)
    .map((d) => {
      const u = unit(v.u[d])
      return e.at[d] === 1 ? { x: -u.x, y: -u.y } : u
    })
    .filter((p) => p.x !== 0 || p.y !== 0)
}

/** Marcas de un eje, elegidas como pgfplots según su largo en pantalla. */
export function ticks3(el: Axis3DElement, l: Limits3, dir: Dir, v = viewOf(el)): TickSet {
  const len = length(v, dir)
  if (len < 1e-3) return { ticks: [], exp: 0, custom: false }
  return tickSet(el[`${dir}Ticks`], l[dir][0], l[dir][1], len, 3)
}

/** Contorno del cubo proyectado, en orden: lo de fuera se recorta. */
export function hull(v: View): Point[] {
  const pts = [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z) => cubeCm(v, { x, y, z }))))
  pts.sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (list: Point[]): Point[] => {
    const out: Point[] = []
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2)
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-9) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(pts), ...half(pts.reverse())]
}

/** Punto de vista tras arrastrar `dx`, `dy` píxeles: a la derecha gira, hacia abajo se ve más desde arriba. */
export function dragView(start: { az: number; el: number }, dx: number, dy: number, step: number): typeof start {
  const snap = (v: number): number => Math.round(v / step) * step + 0
  const az = snap(start.az - dx * 0.5)
  return { az: az - 360 * Math.ceil((az - 180) / 360) + 0, el: Math.min(Math.max(snap(start.el + dy * 0.5), -90), 90) }
}
