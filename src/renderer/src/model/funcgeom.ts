// Geometría de las funciones dibujadas: tramos donde existen, puntos muestreados y caja. Lógica pura.
import type { FuncElement, Point } from './types'
import { compileExpr, constValue, getPeak, resetPeak } from '@/math/expr'

/** Más lejos que esto del origen de la función (cm) la curva se corta: si no, una asíntota haría una figura enorme. */
export const LIMIT_CM = 20
/** Divisiones del dominio para buscar dónde existe la función. */
const SCAN = 1000
/** Un salto mayor que esto (cm) entre dos puntos vecinos se examina por si es una discontinuidad. */
const JUMP_CM = 0.5
/** TeX no puede calcular con números mayores (su límite es 16383). */
export const TEX_MAX = 16000
/** Más tramos que estos no se dibujan. */
const MAX_PIECES = 100

/** Tramo continuo de la función, de `a` a `b` (valores de la variable). */
export interface FuncPiece {
  a: number
  b: number
  /** Puntos relativos al origen de la función, en cm: los mismos que calculará TikZ. */
  pts: Point[]
}

export interface FuncGeom {
  /** Dominio pedido, ya evaluado. */
  min: number
  max: number
  pieces: FuncPiece[]
  /** Algún cálculo intermedio se sale de lo que admite TeX: hay que exportar los puntos. */
  overflow: boolean
  /** La curva se ha cortado por LIMIT_CM. */
  cut: boolean
}

type Keys = 'mode' | 'exprX' | 'exprY' | 'min' | 'max' | 'samples' | 'scaleX' | 'scaleY' | 'yMin' | 'yMax'

export function funcVar(mode: FuncElement['mode']): 'x' | 't' {
  return mode === 'param' ? 't' : 'x'
}

function compute(el: Pick<FuncElement, Keys>): FuncGeom | null {
  const v = funcVar(el.mode)
  const ey = compileExpr(el.exprY, v)
  const ex = el.mode === 'param' ? compileExpr(el.exprX, v) : null
  const min = constValue(el.min)
  const max = constValue(el.max)
  if (!ey.ok || (ex && !ex.ok) || min === null || max === null || !(max > min)) return null
  const fy = ey.expr.f
  const fx = ex ? ex.expr.f : (t: number): number => t
  const lo = (el.yMin === '' ? null : constValue(el.yMin)) ?? -Infinity
  const hi = (el.yMax === '' ? null : constValue(el.yMax)) ?? Infinity

  let cut = false
  /** En y(x) el límite solo afecta a la altura. */
  const visible = (x: number, y: number): boolean => {
    if (y < lo - EPS || y > hi + EPS) return false
    const inside = Math.abs(y * el.scaleY) <= LIMIT_CM && (el.mode === 'y' || Math.abs(x * el.scaleX) <= LIMIT_CM)
    if (!inside) cut = true
    return inside
  }
  const pieces = splitCurve({
    fx,
    fy,
    min,
    max,
    samples: el.samples,
    toCm: (x, y) => ({ x: x * el.scaleX, y: y * el.scaleY }),
    visible
  })
  return { min, max, pieces, overflow: getPeak() > TEX_MAX, cut }
}

const EPS = 1e-9

export interface CurveSpec {
  fx: (t: number) => number
  fy: (t: number) => number
  min: number
  max: number
  samples: number
  /** De unidades de la función a cm (respecto a cualquier origen fijo). */
  toCm: (x: number, y: number) => Point
  /** ¿Se dibuja este punto? Solo recibe valores finitos. */
  visible: (x: number, y: number) => boolean
}

/**
 * Parte el dominio en tramos continuos y visibles y calcula los puntos de cada uno (en cm).
 * El pico de cálculo (`getPeak`) queda referido solo a los puntos de los tramos.
 */
export function splitCurve({ fx, fy, min, max, samples, toCm, visible }: CurveSpec): FuncPiece[] {
  const at = (t: number): Point => toCm(fx(t), fy(t))
  /** El punto existe y se dibuja. */
  const ok = (t: number): boolean => {
    const x = fx(t)
    const y = fy(t)
    return Number.isFinite(x) && Number.isFinite(y) && visible(x, y)
  }

  const width = max - min
  // Los extremos hallados (no los pedidos) se redondean hacia dentro a este número de decimales.
  const digits = Math.min(6, Math.max(0, Math.ceil(-Math.log10(width / SCAN) - EPS)))
  const pow = 10 ** digits
  const dist = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y)
  /** Redondea un extremo hacia dentro del tramo; si el redondeo cae al otro lado del salto, un paso más adentro. */
  const inward = (t: number, up: boolean): number => {
    const k = up ? Math.ceil(t * pow - 1e-6) : Math.floor(t * pow + 1e-6)
    const r = Number((k / pow).toFixed(digits))
    const same = (up ? r >= t : r <= t) || (ok(r) && dist(at(r), at(t)) < JUMP_CM / 2)
    return (same ? r : Number(((up ? k + 1 : k - 1) / pow).toFixed(digits))) + 0
  }
  const t = (i: number): number => (i === SCAN ? max : min + (width * i) / SCAN)
  /** Último valor válido entre `good` (válido) y `bad` (no válido). */
  const edge = (good: number, bad: number): number => {
    for (let k = 0; k < 40; k++) {
      const m = (good + bad) / 2
      if (ok(m)) good = m
      else bad = m
    }
    return good
  }
  /** Si entre a y b (válidos) hay un salto que no se reduce al acercarse, los dos lados del salto; si no, null. */
  const jump = (a: number, b: number): [number, number] | null => {
    const d0 = dist(at(a), at(b))
    if (d0 <= JUMP_CM) return null
    for (let k = 0; k < 40; k++) {
      const m = (a + b) / 2
      if (m === a || m === b) break
      if (!ok(m)) return [edge(a, m), edge(b, m)]
      if (dist(at(a), at(m)) >= dist(at(m), at(b))) b = m
      else a = m
    }
    return dist(at(a), at(b)) > d0 / 4 ? [a, b] : null
  }

  const ranges: [number, number][] = []
  let start: number | null = ok(min) ? min : null
  const close = (end: number): void => {
    if (start !== null) ranges.push([start === min ? min : inward(start, true), end === max ? max : inward(end, false)])
    start = null
  }
  for (let i = 1; i <= SCAN && ranges.length <= MAX_PIECES; i++) {
    const p = t(i - 1)
    const q = t(i)
    if (ok(q)) {
      if (start === null) start = edge(q, p)
      else {
        const j = jump(p, q)
        if (j) {
          close(j[0])
          start = j[1]
        }
      }
    } else if (start !== null) close(edge(p, q))
  }
  close(max)
  if (ranges.length > MAX_PIECES) {
    resetPeak()
    return []
  }

  resetPeak()
  const n = Math.max(2, Math.round(samples))
  return ranges
    .filter(([a, b]) => b > a)
    .map(([a, b]) => ({
      a,
      b,
      pts: Array.from({ length: n }, (_, i) => at(i === n - 1 ? b : a + ((b - a) * i) / (n - 1))).filter(
        (p) => Number.isFinite(p.x) && Number.isFinite(p.y)
      )
    }))
    .filter((p) => p.pts.length >= 2)
}

const cache = new Map<string, FuncGeom | null>()

/** Tramos de la función, relativos a su origen (mover la función no recalcula nada). null = expresión no válida. */
export function funcGeom(el: Pick<FuncElement, Keys>): FuncGeom | null {
  const key = JSON.stringify([
    el.mode,
    el.mode === 'param' ? el.exprX : '',
    el.exprY,
    el.min,
    el.max,
    el.samples,
    el.scaleX,
    el.scaleY,
    el.yMin,
    el.yMax
  ])
  let g = cache.get(key)
  if (g === undefined) {
    g = compute(el)
    if (cache.size > 200) cache.clear()
    cache.set(key, g)
  }
  return g
}

/** Puntos de cada tramo en el documento (cm). */
export function funcPieces(el: FuncElement): Point[][] {
  const g = funcGeom(el)
  return g ? g.pieces.map((p) => p.pts.map((q) => ({ x: q.x + el.pos.x, y: q.y + el.pos.y }))) : []
}

/** Medio lado (cm) del recuadro que sustituye a una función sin ningún punto que dibujar. */
export const EMPTY_HALF_CM = 0.4

/** Todos los puntos; si no hay ninguno, las esquinas del recuadro que la sustituye (para poder seleccionarla). */
export function funcOutline(el: FuncElement): Point[] {
  const pts = funcPieces(el).flat()
  if (pts.length > 0) return pts
  const h = EMPTY_HALF_CM
  return [
    { x: el.pos.x - h, y: el.pos.y - h },
    { x: el.pos.x + h, y: el.pos.y + h }
  ]
}

/** Constante de `smooth` en TikZ: tensión 0.5 × 0.2775. */
const TENSION = 0.5 * 0.2775

/**
 * Trazo SVG de un tramo ya en pantalla. `smooth`: mismos controles que el `plot[smooth]` de TikZ (en cada punto
 * interior, tangente paralela a la cuerda entre sus vecinos).
 */
export function piecePath(pts: Point[], smooth: boolean): string {
  const f = (p: Point): string => `${Number(p.x.toFixed(2))} ${Number(p.y.toFixed(2))}`
  if (!smooth || pts.length < 3) return `M${pts.map(f).join(' L')}`
  let d = `M${f(pts[0])}`
  let out = pts[0]
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]
    const next = pts[i + 1]
    const v = next ? { x: TENSION * (next.x - pts[i - 1].x), y: TENSION * (next.y - pts[i - 1].y) } : { x: 0, y: 0 }
    d += ` C${f(out)} ${f({ x: p.x - v.x, y: p.y - v.y })} ${f(p)}`
    out = { x: p.x + v.x, y: p.y + v.y }
  }
  return d
}
