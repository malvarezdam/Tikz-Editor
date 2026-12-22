// Geometría de los ejes de pgfplots: límites, marcas (mismas reglas que pgfplots) y puntos de sus gráficos. Lógica pura.
import type { AxisElement, Plot, Point } from './types'
import { compileExpr, constValue } from '@/math/expr'
import { PT_PER_CM } from '@/canvas/viewport'
import { funcVar, splitCurve, type FuncPiece } from './funcgeom'

/** Lo que decide cómo se pasa de unidades de los ejes a cm. */
export type Scale = Pick<AxisElement, 'w' | 'h' | 'xLog' | 'yLog' | 'polar'>

export interface Limits {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Límites ya evaluados, o null si no son válidos (el panel no los deja guardar así). En polares, 360° y [0, yMax]. */
export function axisLimits(
  el: Pick<AxisElement, 'xMin' | 'xMax' | 'yMin' | 'yMax' | 'xLog' | 'yLog' | 'polar'>
): Limits | null {
  if (el.polar) {
    const r = constValue(el.yMax)
    return r === null || r <= 0 ? null : { x0: 0, x1: 360, y0: 0, y1: r }
  }
  const [x0, x1, y0, y1] = [el.xMin, el.xMax, el.yMin, el.yMax].map(constValue)
  if (x0 === null || x1 === null || y0 === null || y1 === null || x1 <= x0 || y1 <= y0) return null
  if ((el.xLog && x0 <= 0) || (el.yLog && y0 <= 0)) return null
  return { x0, x1, y0, y1 }
}

/** Radio de unos ejes polares, en cm. */
export function polarRadius(el: Pick<AxisElement, 'w' | 'h'>): number {
  return Math.min(el.w, el.h) / 2
}

/** De unidades de los ejes a cm desde su esquina inferior izquierda. NaN donde una escala logarítmica no llega. */
export function toAxisCm(el: Scale, l: Limits): (x: number, y: number) => Point {
  if (el.polar) {
    const k = polarRadius(el) / l.y1
    return (x, y) => {
      const a = (x * Math.PI) / 180
      return { x: el.w / 2 + k * y * Math.cos(a), y: el.h / 2 + k * y * Math.sin(a) }
    }
  }
  const along = (log: boolean, a: number, b: number, len: number): ((v: number) => number) => {
    if (!log) return (v) => ((v - a) / (b - a)) * len
    const [la, lb] = [Math.log10(a), Math.log10(b)]
    return (v) => (v > 0 ? ((Math.log10(v) - la) / (lb - la)) * len : NaN)
  }
  const fx = along(el.xLog, l.x0, l.x1, el.w)
  const fy = along(el.yLog, l.y0, l.y1, el.h)
  return (x, y) => ({ x: fx(x), y: fy(y) })
}

/** Paso "redondo" (1, 2 o 5 por una potencia de 10) más cercano a `h`, con los cortes de pgfplots. */
export function niceStep(h: number): number {
  let e = Math.floor(Math.log10(h) + 1e-9)
  const m = h / 10 ** e
  let s: number
  if (m < 1.5) s = 1
  else if (m < 3.5) s = 2
  else if (m < 7.5) s = m < 2 ? 2 : 5
  else {
    s = 1
    e++
  }
  return Number(`${s}e${e}`)
}

/** Marcas automáticas de un eje de `len` cm, las mismas que elige pgfplots. `least` = las que pide como poco (3 en 3D). */
export function autoTicks(min: number, max: number, len: number, least = 4): number[] {
  const wanted = Math.floor((len * PT_PER_CM) / 35) + 1
  const tol = (max - min) * 1e-5
  let step = 0
  // Si caben menos de dos marcas, pgfplots repite pidiendo una más.
  for (let n = least; n < 19; n++) {
    step = niceStep((max - min) / (Math.max(n, wanted) - 1))
    if (Math.trunc(min / step) * step + step <= max + tol) break
  }
  const out: number[] = []
  for (let k = Math.ceil((min - tol) / step); k * step <= max + tol; k++)
    out.push(Number((k * step).toPrecision(12)) + 0)
  return out
}

/** Exponentes de las marcas automáticas de un eje logarítmico, como los elige pgfplots, y si van de una en una décadas. */
export function logTicks(min: number, max: number, len: number): { exps: number[]; decades: boolean } {
  const [a, b] = [Math.log10(min), Math.log10(max)]
  const tol = (b - a) * 1e-5
  const n = Math.max(3, Math.floor((len * PT_PER_CM) / 35) + 1)
  const below = (v: number): number => Math.trunc(v) - (a < 0 ? 1 : 0)
  let step = (b - a) / (n - 1)
  step = step < 2 ? 1 : Math.floor(step)
  let from = below(a + (a < 0 ? -tol : tol))
  if (step > 1 && 2 * (a - from) < step) from++
  const decades = step === 1 && b >= from + 2
  if (b + tol < from + 2 * step) {
    // Menos de una década o poco más: potencias con decimales.
    step = niceStep((b - a) / (n - 1 > 2 ? n - 2 : n - 1))
    from = below(a / step) * step
  }
  const exps: number[] = []
  for (let k = 0; from + k * step <= b + tol; k++) {
    const e = Number((from + k * step).toPrecision(12)) + 0
    if (e >= a - tol) exps.push(e)
  }
  return { exps, decades }
}

/** Marcas menores de un eje logarítmico: 2, 3… 9 veces cada potencia de 10. */
export function logMinor(min: number, max: number, len: number): number[] {
  if (!logTicks(min, max, len).decades) return []
  const out: number[] = []
  for (let e = Math.floor(Math.log10(min)); 10 ** e < max; e++)
    for (let k = 2; k < 10; k++) if (k * 10 ** e > min && k * 10 ** e < max) out.push(k * 10 ** e)
  return out
}

/** Ángulos marcados en unos ejes polares de radio `r` cm. */
export function polarTicks(r: number): number[] {
  const wanted = Math.floor((2 * Math.PI * r * PT_PER_CM) / 35) + 1
  const h = 360 / (Math.max(4, wanted) - 1)
  const step = h > 67 ? 90 : h > 30 - 1e-3 ? 45 : h > 18 ? 30 : h > 10 ? 15 : h > 6 ? 10 : 5
  return Array.from({ length: 360 / step }, (_, i) => i * step)
}

export interface Tick {
  v: number
  /** Texto (puede ser una fórmula `$...$`). */
  label: string
}

export interface TickSet {
  ticks: Tick[]
  /** Potencia de 10 común sacada de las etiquetas (se escribe aparte, "·10^exp"). 0 = ninguna. */
  exp: number
  /** Las etiquetas se escriben a mano (llevan π). */
  custom: boolean
}

function exponent(v: number): number {
  return v === 0 ? -Infinity : Math.floor(Math.log10(Math.abs(v)) + 1e-12)
}

/** Número como lo escribe pgfplots: 2 decimales, coma de millares y notación científica fuera de 0.1…99999. */
export function tickText(v: number): string {
  const e = exponent(v)
  if (v !== 0 && (e < -1 || e > 4)) {
    const m = Number((v / 10 ** e).toFixed(2))
    return `$${m}\\cdot 10^{${e}}$`
  }
  const [int, dec] = String(Math.abs(Number(v.toFixed(2)))).split('.')
  const sign = v < 0 && Number(v.toFixed(2)) !== 0 ? '−' : ''
  return sign + int.replace(/\B(?=(\d{3})+$)/g, ',') + (dec ? `.${dec}` : '')
}

/** "3*pi/2" → `$3\pi/2$` */
function piLabel(src: string): string {
  return `$${src.replace(/\s|\*/g, '').replaceAll('π', 'pi').replaceAll('pi', '\\pi ').trim()}$`
}

export const NO_TICKS = 'no'

/** Lista de marcas escrita por el usuario ("0, pi/2, pi"), o null si alguna no es un número. */
export function parseTicks(src: string): Tick[] | null {
  const items = src
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => s !== '')
  const vals = items.map(constValue)
  if (vals.length === 0 || vals.includes(null)) return null
  return items.map((s, i) => ({ v: vals[i]!, label: piLabel(s) }))
}

/** "Enero, {a, b}, $f(x,y)$" → cada nombre; las comas entre llaves o dentro de una fórmula no separan. */
export function splitNames(src: string): string[] {
  const out: string[] = []
  let cur = ''
  let depth = 0
  let math = false
  for (const ch of src) {
    if (ch === '{') depth++
    else if (ch === '}') depth--
    else if (ch === '$') math = !math
    if (ch === ',' && depth <= 0 && !math) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (src.trim() !== '') out.push(cur)
  return out.map((s) => s.trim().replace(/^\{(.*,.*)\}$/s, '$1'))
}

export function joinNames(names: string[]): string {
  return names.map((n) => (splitNames(n).length > 1 ? `{${n}}` : n)).join(', ')
}

/** Marcas de los ejes `el` en una dirección, ya con sus nombres, escala y clase de ejes. */
export function axisTicks(el: AxisElement, l: Limits, axis: 'x' | 'y'): TickSet {
  const x = axis === 'x'
  const src = x ? el.xTicks : el.yTicks
  const names = splitNames(x ? el.xNames : el.yNames)
  const [min, max] = x ? [l.x0, l.x1] : [l.y0, l.y1]
  const len = el.polar ? polarRadius(el) : x ? el.w : el.h
  const log = !el.polar && (x ? el.xLog : el.yLog)
  if (src === NO_TICKS) return { ticks: [], exp: 0, custom: false }
  const list = src === '' ? null : parseTicks(src)
  /** Un ángulo con π está en radianes. */
  const turn = el.polar && x && /pi|π/.test(src) ? 180 / Math.PI : 1
  const inside = (t: Tick): boolean => {
    const tol = (max - min) * 1e-5
    return t.v >= min - (log ? min * 1e-5 : tol) && t.v <= max + tol && !(el.polar && x && t.v >= 360 - tol)
  }
  if (names.length > 0) {
    const at = list ? list.map((t) => t.v * turn) : names.map((_, i) => i + 1)
    const ticks = at.slice(0, names.length).map((v, i) => ({ v, label: names[i] }))
    return { ticks: ticks.filter(inside), exp: 0, custom: true }
  }
  if (list && turn !== 1)
    return { ticks: list.map((t) => ({ ...t, v: t.v * turn })).filter(inside), exp: 0, custom: true }
  if (el.polar && x)
    return {
      ticks: (list?.map((t) => t.v) ?? polarTicks(len)).map((v) => ({ v, label: tickText(v) })).filter(inside),
      exp: 0,
      custom: false
    }
  if (log && list)
    return {
      ticks: list.map((t) => ({ v: t.v, label: /pi|π/.test(src) ? t.label : tickText(t.v) })).filter(inside),
      exp: 0,
      custom: true
    }
  if (log)
    return {
      ticks: logTicks(min, max, len).exps.map((e) => ({ v: 10 ** e, label: `$10^{${Number(e.toFixed(2))}}$` })),
      exp: 0,
      custom: false
    }
  return tickSet(src, min, max, len)
}

/** Marcas de un eje lineal: automáticas (''), ninguna ('no') o las de la lista `src` que caen dentro. */
export function tickSet(src: string, min: number, max: number, len: number, least = 4): TickSet {
  if (src === NO_TICKS) return { ticks: [], exp: 0, custom: false }
  const list = src === '' ? null : parseTicks(src)
  const custom = list !== null && /pi|π/.test(src)
  const tol = (max - min) * 1e-5
  if (list && custom) return { ticks: list.filter((t) => t.v >= min - tol && t.v <= max + tol), exp: 0, custom }
  const vals = list
    ? list.map((t) => t.v).filter((v) => v >= min - tol && v <= max + tol)
    : autoTicks(min, max, len, least)
  // Potencia común: solo si el límite mayor pasa de 9999 o no llega a 0.1.
  const e = Math.max(exponent(min), exponent(max))
  const exp = vals.length > 0 && (e > 3 || e < -1) ? e : 0
  return { ticks: vals.map((v) => ({ v, label: tickText(Number((v / 10 ** exp).toPrecision(12))) })), exp, custom }
}

/** Una curva se calcula hasta esta distancia de los ejes, en veces su tamaño: lo de fuera se recorta. */
const MARGIN = 2
/** Los datos más lejanos (cm) no se dibujan: TeX no puede situarlos. */
const FAR_CM = 300

export interface PlotGeom {
  /** Dominio completo de la variable (0, 0 en los datos). */
  min: number
  max: number
  /** Tramos en cm desde la esquina inferior izquierda de los ejes. */
  pieces: FuncPiece[]
}

function compute(p: Plot, l: Limits, el: Scale): PlotGeom | null {
  const { w, h, polar } = el
  const toCm = toAxisCm(el, l)
  if (p.kind === 'data') {
    const pts = nearPoints(p, l, el).map((q) => toCm(q.x, q.y))
    return { min: 0, max: 0, pieces: pts.length > 0 ? [{ a: 0, b: 0, pts }] : [] }
  }
  const v = funcVar(p.kind === 'param' ? 'param' : 'y')
  const ey = compileExpr(p.exprY, v)
  const ex = p.kind === 'param' ? compileExpr(p.exprX, v) : null
  // Curvas polares: las dos expresiones usan el ángulo en radianes; los ejes, en grados.
  const min = p.min === '' ? (polar ? 0 : l.x0) : constValue(p.min)
  const max = p.max === '' ? (polar ? 2 * Math.PI : l.x1) : constValue(p.max)
  if (!ey.ok || (ex && !ex.ok) || min === null || max === null || !(max > min)) return null
  const mx = MARGIN * w
  const my = MARGIN * h
  const visible = (x: number, y: number): boolean => {
    const c = toCm(x, y)
    return c.y >= -my && c.y <= h + my && ((p.kind === 'y' && !polar) || (c.x >= -mx && c.x <= w + mx))
  }
  const deg = polar ? 180 / Math.PI : 1
  const fx = ex ? (t: number): number => ex.expr.f(t) * deg : (t: number): number => t * deg
  const fy = ey.expr.f
  if (p.kind === 'y' && el.xLog && !polar) {
    // pgfplots reparte los puntos por igual en la escala logarítmica.
    if (min <= 0) return null
    const [a, b] = [Math.log10(min), Math.log10(max)]
    const curve = { fx: (u: number) => 10 ** u, fy: (u: number) => fy(10 ** u), min: a, max: b }
    const pieces = splitCurve({ ...curve, samples: p.samples, toCm, visible })
    const back = (u: number): number => (u === a ? min : u === b ? max : Number((10 ** u).toPrecision(7)))
    return { min, max, pieces: pieces.map((s) => ({ ...s, a: back(s.a), b: back(s.b) })) }
  }
  return { min, max, pieces: splitCurve({ fx, fy, min, max, samples: p.samples, toCm, visible }) }
}

/** Datos que TeX puede situar. */
export function nearPoints(p: Plot, l: Limits, el: Scale): Point[] {
  const toCm = toAxisCm(el, l)
  return p.points.filter((q) => {
    const c = toCm(q.x, q.y)
    return Math.abs(c.x) <= FAR_CM && Math.abs(c.y) <= FAR_CM
  })
}

const cache = new Map<string, PlotGeom | null>()

/** Puntos de un gráfico de los ejes `el`. null = expresión o límites no válidos. */
export function plotGeom(p: Plot, el: AxisElement): PlotGeom | null {
  const l = axisLimits(el)
  if (!l || p.kind === 'between') return null
  const def = p.kind === 'data' ? p.points : [p.kind === 'param' ? p.exprX : '', p.exprY, p.min, p.max, p.samples]
  const key = JSON.stringify([p.kind, def, l, el.w, el.h, el.xLog, el.yLog, el.polar])
  let g = cache.get(key)
  if (g === undefined) {
    g = compute(p, l, el)
    if (cache.size > 200) cache.clear()
    cache.set(key, g)
  }
  return g
}

/** ¿Hay leyenda? */
export function hasLegend(el: { plots: { legend: string }[] }): boolean {
  return el.plots.some((p) => p.legend.trim() !== '')
}
