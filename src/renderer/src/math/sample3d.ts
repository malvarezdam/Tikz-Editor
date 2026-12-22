// Puntos y caras de los gráficos 3D, en unidades de los ejes. Lógica pura.
import type { Axis3DElement, Plot3, Point3 } from '@/model/types'
import { limits3, viewOf, type Limits3 } from '@/model/axis3d'
import { compileExpr, constValue } from './expr'

/** Puntos por lado de una superficie, como mucho: con más, pdflatex se queda sin memoria. */
export const MAX_SURF = 60
/** Lo que se sale de los ejes más de estas veces su tamaño no se dibuja: TeX no puede situarlo. */
const FAR = 10

/** Desde y hasta dónde llega un eje contando el margen `FAR`. */
export function reach([a, b]: [number, number]): [number, number] {
  return [a - FAR * (b - a), b + FAR * (b - a)]
}

export interface Surface {
  xs: number[]
  ys: number[]
  /** z[j][i] en (xs[i], ys[j]); null = no hay superficie ahí. */
  z: (number | null)[][]
  /** Falta algún punto. */
  holes: boolean
  /** Algún punto existe pero queda demasiado lejos. */
  far: boolean
}

export interface Curve3 {
  /** Tramos seguidos. */
  pieces: Point3[][]
  holes: boolean
  /** Ejes en los que algún punto queda demasiado lejos. */
  far: ('x' | 'y' | 'z')[]
}

const steps = (a: number, b: number, n: number): number[] =>
  Array.from({ length: n }, (_, i) => (i === n - 1 ? b : a + ((b - a) * i) / (n - 1)))

/** Dominio de una superficie: el suyo o el de los ejes. null si no es válido. */
export function surfDomain(p: Plot3, l: Limits3): { x: [number, number]; y: [number, number] } | null {
  const v = (s: string, or: number): number | null => (s === '' ? or : constValue(s))
  const [x0, x1, y0, y1] = [v(p.min, l.x[0]), v(p.max, l.x[1]), v(p.yMin, l.y[0]), v(p.yMax, l.y[1])]
  if (x0 === null || x1 === null || y0 === null || y1 === null || x1 <= x0 || y1 <= y0) return null
  return { x: [x0, x1], y: [y0, y1] }
}

function sampleSurface(p: Plot3, l: Limits3): Surface | null {
  const r = compileExpr(p.exprZ, 'x', 'y')
  const d = surfDomain(p, l)
  if (!r.ok || !d) return null
  const [xs, ys] = [steps(...d.x, p.samples), steps(...d.y, p.samples)]
  const [lo, hi] = reach(l.z)
  let holes = false
  let far = false
  const z = ys.map((y) =>
    xs.map((x) => {
      const v = r.expr.f(x, y)
      if (Number.isFinite(v) && v >= lo && v <= hi) return v
      holes = true
      if (Number.isFinite(v)) far = true
      return null
    })
  )
  return { xs, ys, z, holes, far }
}

function sampleCurve(p: Plot3, l: Limits3): Curve3 | null {
  let pts: Point3[]
  if (p.kind === 'data') pts = p.points
  else {
    const [x, y, z] = [p.exprX, p.exprY, p.exprZ].map((s) => compileExpr(s, 't'))
    const [a, b] = [constValue(p.min), constValue(p.max)]
    if (!x.ok || !y.ok || !z.ok || a === null || b === null || b <= a) return null
    pts = steps(a, b, p.samples).map((t) => ({ x: x.expr.f(t), y: y.expr.f(t), z: z.expr.f(t) }))
  }
  const far = new Set<'x' | 'y' | 'z'>()
  const pieces: Point3[][] = [[]]
  for (const q of pts) {
    let ok = true
    for (const k of ['x', 'y', 'z'] as const) {
      const [lo, hi] = reach(l[k])
      if (!Number.isFinite(q[k])) ok = false
      else if (q[k] < lo || q[k] > hi) {
        ok = false
        far.add(k)
      }
    }
    if (ok) pieces[pieces.length - 1].push(q)
    // Una tabla de puntos no se parte: los que quedan lejos se saltan.
    else if (p.kind === 'curve' && pieces[pieces.length - 1].length > 0) pieces.push([])
  }
  const real = pieces.filter((s) => s.length > 0)
  return { pieces: real, holes: real.reduce((n, s) => n + s.length, 0) < pts.length, far: [...far] }
}

const cache = new Map<string, Surface | Curve3 | null>()

function cached<T extends Surface | Curve3>(p: Plot3, l: Limits3, make: () => T | null): T | null {
  const key = JSON.stringify([p.kind, p.exprX, p.exprY, p.exprZ, p.min, p.max, p.yMin, p.yMax, p.samples, p.points, l])
  let g = cache.get(key)
  if (g === undefined) {
    g = make()
    if (cache.size > 60) cache.clear()
    cache.set(key, g)
  }
  return g as T | null
}

/** Superficie calculada. null = expresión o dominio no válidos, o ejes sin límites. */
export function surfaceOf(p: Plot3, el: Axis3DElement): Surface | null {
  const l = limits3(el)
  return l && p.kind === 'surf' ? cached(p, l, () => sampleSurface(p, l)) : null
}

/** Curva o puntos calculados. */
export function curveOf(p: Plot3, el: Axis3DElement): Curve3 | null {
  const l = limits3(el)
  return l && p.kind !== 'surf' ? cached(p, l, () => sampleCurve(p, l)) : null
}

/** Valores de z que cubre el mapa de colores: los de todas las superficies de los ejes, como en pgfplots. */
export function metaRange(el: Axis3DElement): [number, number] | null {
  let [lo, hi] = [Infinity, -Infinity]
  for (const p of el.plots)
    for (const row of surfaceOf(p, el)?.z ?? [])
      for (const v of row)
        if (v !== null) {
          lo = Math.min(lo, v)
          hi = Math.max(hi, v)
        }
  return lo <= hi ? [lo, hi] : null
}

/** ¿Alguna superficie usa el mapa de colores? */
export function usesMap(el: Axis3DElement): boolean {
  return el.plots.some((p) => p.kind === 'surf' && (p.look === 'mesh' ? p.style.stroke : p.style.fill) === null)
}

export interface Cell {
  pts: Point3[]
}

/** Caras de una superficie, de la más lejana a la más cercana: así cada una tapa a las de detrás. */
export function cellsOf(s: Surface, el: Axis3DElement): Cell[] {
  const { front } = viewOf(el)
  const order = (n: number, near: 0 | 1): number[] => {
    const list = Array.from({ length: n }, (_, i) => i)
    return near === 1 ? list : list.reverse()
  }
  const out: Cell[] = []
  for (const j of order(s.ys.length - 1, front.y))
    for (const i of order(s.xs.length - 1, front.x)) {
      const pts = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1]
      ].map(([a, b]) => ({ x: s.xs[a], y: s.ys[b], z: s.z[b][a] }))
      if (pts.every((p): p is Point3 => p.z !== null)) out.push({ pts: pts as Point3[] })
    }
  return out
}

/** Límites redondos de z (y de x e y si hay curvas o puntos) que abarcan lo dibujado; null si no hay nada. `tidy` = false: justos. */
export function fit3(el: Axis3DElement, tidy = true): Partial<Axis3DElement> | null {
  // Sin límite de z: si no, lo que se sale no contaría.
  const l = limits3(el)
  if (!l) return null
  const wide: Limits3 = { ...l, z: [-1e6, 1e6] }
  const vals: Record<'x' | 'y' | 'z', number[]> = { x: [], y: [], z: [] }
  for (const p of el.plots) {
    if (p.kind === 'surf') {
      for (const row of sampleSurface(p, wide)?.z ?? []) for (const v of row) if (v !== null) vals.z.push(v)
      continue
    }
    const far: Limits3 = { x: [-1e6, 1e6], y: [-1e6, 1e6], z: [-1e6, 1e6] }
    for (const s of sampleCurve(p, far)?.pieces ?? [])
      for (const q of s) for (const k of ['x', 'y', 'z'] as const) vals[k].push(q[k])
  }
  const out: Partial<Axis3DElement> = {}
  for (const k of ['x', 'y', 'z'] as const) {
    if (vals[k].length === 0) continue
    let lo = vals[k].reduce((a, b) => Math.min(a, b))
    let hi = vals[k].reduce((a, b) => Math.max(a, b))
    // Las superficies ocupan los ejes en x e y: ahí solo se agranda.
    if (k !== 'z' && el.plots.some((p) => p.kind === 'surf')) [lo, hi] = [Math.min(lo, l[k][0]), Math.max(hi, l[k][1])]
    if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1]
    const step = 10 ** Math.floor(Math.log10((hi - lo) / 4))
    const round = (v: number, f: (n: number) => number): string => {
      if (!tidy) return String(v)
      return String(Number((f(Number((v / step).toPrecision(9))) * step).toPrecision(9)) + 0)
    }
    out[`${k}Min`] = round(lo, Math.floor)
    out[`${k}Max`] = round(hi, Math.ceil)
  }
  return Object.keys(out).length > 0 ? out : null
}
