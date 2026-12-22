// Barras, áreas, rellenos entre curvas, límites automáticos y tablas de datos de unos ejes. Lógica pura.
import type { AxisElement, Id, Plot, Point } from './types'
import { PT_PER_CM } from '@/canvas/viewport'
import { constValue } from '@/math/expr'
import { axisLimits, joinNames, niceStep, plotGeom, toAxisCm, type Limits } from './axis'
import { makePlot } from './defaults'
import { mixWhite } from './palette'
import { tr } from '../../../shared/i18n'

/** Separación entre barras vecinas en pgfplots. */
export const BAR_GAP_CM = 2 / PT_PER_CM
/** Parte del hueco entre dos posiciones que ocupan las barras con ancho automático. */
const BAR_FILL = 0.7

export interface Bar {
  x: number
  y: number
  w: number
  h: number
}

/** Gráficos de barras que se ven, en su orden. */
export function barPlots(el: AxisElement): Plot[] {
  if (el.polar) return []
  return el.plots.filter((p) => p.kind === 'data' && p.bar && p.style.stroke !== null && p.points.length > 0)
}

/** Ancho de cada barra, en cm. */
export function barWidth(el: AxisElement, l: Limits): number {
  if (el.barWidth > 0) return el.barWidth
  const bars = barPlots(el)
  const toCm = toAxisCm(el, l)
  const vertical = el.barDir === 'y'
  const at = bars
    .flatMap((p) => p.points)
    .map((q) => (vertical ? toCm(q.x, l.y1).x : toCm(l.x1, q.y).y))
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
  let space = (vertical ? el.w : el.h) / 3
  for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > 1e-6) space = Math.min(space, at[i] - at[i - 1])
  const n = el.barStack ? 1 : Math.max(1, bars.length)
  return Math.max(0.02, (BAR_FILL * space - (n - 1) * BAR_GAP_CM) / n)
}

/** Valor del que salen las barras y las áreas: 0, o el límite si la escala es logarítmica. */
function origin(log: boolean, min: number): number {
  return log ? min : 0
}

/** Rectángulos (cm, desde la esquina de los ejes) del gráfico de barras `p`. */
export function barRects(p: Plot, el: AxisElement): Bar[] {
  const l = axisLimits(el)
  const bars = barPlots(el)
  const k = bars.findIndex((b) => b.id === p.id)
  if (!l || k < 0) return []
  const toCm = toAxisCm(el, l)
  const vertical = el.barDir === 'y'
  const bw = barWidth(el, l)
  const n = bars.length
  const shift = el.barStack ? 0 : -0.5 * (n * bw + (n - 1) * BAR_GAP_CM) + (k + 0.5) * bw + k * BAR_GAP_CM
  const zero = vertical ? origin(el.yLog, l.y0) : origin(el.xLog, l.x0)
  return p.points.flatMap((q, i) => {
    const v = vertical ? q.y : q.x
    let from = zero
    let to = v
    if (el.barStack) {
      // pgfplots apila por orden de los puntos; positivos y negativos por separado.
      for (const b of bars.slice(0, k)) {
        const o = b.points[i]
        const u = o === undefined ? 0 : vertical ? o.y : o.x
        if (u < 0 === v < 0) from += u
      }
      to = from + v
    }
    const [a, b] = vertical ? [toCm(q.x, from), toCm(q.x, to)] : [toCm(from, q.y), toCm(to, q.y)]
    const r = vertical
      ? { x: a.x + shift - bw / 2, y: Math.min(a.y, b.y), w: bw, h: Math.abs(b.y - a.y) }
      : { x: Math.min(a.x, b.x), y: a.y + shift - bw / 2, w: Math.abs(b.x - a.x), h: bw }
    return [r.x, r.y, r.w, r.h].every((c) => Number.isFinite(c) && Math.abs(c) < 1000) ? [r] : []
  })
}

/** Altura (cm) hasta la que baja el área de una curva: la del 0, sin salir de los ejes. */
export function areaBase(el: AxisElement, l: Limits): number {
  const y = toAxisCm(el, l)(l.x0, Math.min(Math.max(origin(el.yLog, l.y0), l.y0), l.y1)).y
  return Math.min(Math.max(y, 0), el.h)
}

/** ¿El área del gráfico baja hasta el eje? Las curvas paramétricas y las polares se rellenan por dentro. */
export function closesDown(p: Plot, el: AxisElement): boolean {
  return p.kind !== 'param' && !el.polar
}

/** ¿Puede ser borde de un relleno entre curvas? */
export function canBound(p: Plot): boolean {
  return p.kind !== 'between' && !p.bar
}

export interface Between {
  a: Plot
  /** null = el eje horizontal. */
  b: Plot | null
  /** Los dos bordes, en cm, ya recortados al dominio y en el mismo sentido. */
  top: Point[]
  bottom: Point[]
}

/** Deja de una línea lo que cae entre x0 y x1 (cm). */
function clipX(pts: Point[], x0: number, x1: number): Point[] {
  const out: Point[] = []
  const at = (a: Point, b: Point, x: number): Point => ({ x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) })
  pts.forEach((p, i) => {
    const q = pts[i - 1]
    if (q) {
      const cuts = [x0, x1].filter((x) => (q.x - x) * (p.x - x) < 0)
      if (p.x < q.x) cuts.reverse()
      out.push(...cuts.map((x) => at(q, p, x)))
    }
    if (p.x >= x0 - 1e-9 && p.x <= x1 + 1e-9) out.push(p)
  })
  return out
}

/** Bordes de un relleno entre curvas, o el motivo por el que no se puede dibujar. */
export function between(p: Plot, el: AxisElement): Between | string {
  const l = axisLimits(el)
  if (!l || el.polar) return tr('Los ejes polares no admiten rellenos entre curvas.')
  const a = el.plots.find((q) => q.id === p.a)
  const b = p.b === '' ? null : el.plots.find((q) => q.id === p.b)
  if (!a || b === undefined || !canBound(a) || (b && !canBound(b))) return tr('Elige las dos curvas.')
  if (a === b) return tr('Elige dos curvas distintas.')
  const toCm = toAxisCm(el, l)
  const line = (q: Plot | null): Point[] | null => {
    if (!q) {
      const y = origin(el.yLog, l.y0)
      return [toCm(l.x0, y), toCm(l.x1, y)]
    }
    const pieces = q.style.stroke === null ? [] : (plotGeom(q, el)?.pieces ?? [])
    return pieces.length === 1 && pieces[0].pts.length > 1 ? pieces[0].pts : null
  }
  const [la, lb] = [line(a), line(b)]
  if (!la || !lb) return tr('No se puede rellenar hasta una curva vacía o partida en tramos.')
  const edge = (src: string, or: number): number => {
    const v = src === '' ? null : constValue(src)
    const x = v === null ? NaN : toCm(v, l.y1).x
    return Number.isNaN(x) ? or : x
  }
  const [x0, x1] = [edge(p.min, -Infinity), edge(p.max, Infinity)]
  const top = clipX(la, x0, x1)
  let bottom = clipX(lb, x0, x1)
  if (top.length < 2 || bottom.length < 2) return tr('No hay nada que rellenar en este dominio.')
  // Los dos en el mismo sentido.
  const dir = (s: Point[]): number => Math.sign(s[s.length - 1].x - s[0].x)
  if (dir(top) * dir(bottom) < 0) bottom = [...bottom].reverse()
  return { a, b, top, bottom }
}

/** Los rellenos van detrás de las curvas, también en el código: pgfplots necesita las curvas antes. */
export function plotOrder(el: AxisElement): Plot[] {
  return [...el.plots.filter((p) => p.kind !== 'between'), ...el.plots.filter((p) => p.kind === 'between')]
}

/** Quita un gráfico y los rellenos que se apoyan en él. */
export function withoutPlot(plots: Plot[], id: Id): Plot[] {
  return plots.filter((p) => p.id !== id && !(p.kind === 'between' && (p.a === id || p.b === id)))
}

// ——— Límites ———

type LimitKeys = 'xMin' | 'xMax' | 'yMin' | 'yMax'

/** Límites redondos que abarcan todos los datos de los ejes (y las barras enteras), o null si no hay datos. */
export function fitLimits(el: AxisElement): Pick<AxisElement, LimitKeys> | null {
  const data = el.plots.filter((p) => p.kind === 'data')
  const pts = data.flatMap((p) => p.points)
  if (pts.length === 0) return null
  const text = (v: number): string => String(Number(v.toPrecision(9)) + 0)
  const round = (v: number, step: number, f: (n: number) => number): string =>
    text(f(Number((v / step).toPrecision(9))) * step)
  const range = (vals: number[], log: boolean): [string, string] | null => {
    const use = log ? vals.filter((v) => v > 0) : vals
    if (use.length === 0) return null
    let lo = use.reduce((a, b) => Math.min(a, b))
    let hi = use.reduce((a, b) => Math.max(a, b))
    if (log) {
      const [a, b] = [Math.floor(Math.log10(lo) + 1e-9), Math.ceil(Math.log10(hi) - 1e-9)]
      return [text(10 ** a), text(10 ** Math.max(b, a + 1))]
    }
    if (lo === hi) {
      const d = lo === 0 ? 1 : Math.abs(lo) / 2
      lo -= d
      hi += d
    }
    const step = niceStep((hi - lo) / 10)
    return [round(lo, step, Math.floor), round(hi, step, Math.ceil)]
  }
  const keep = { xMin: el.xMin, xMax: el.xMax, yMin: el.yMin, yMax: el.yMax }
  if (el.polar) {
    const r = Math.max(...pts.map((q) => Math.abs(q.y)))
    return r > 0 ? { ...keep, yMax: round(r, niceStep(r / 10), Math.ceil) } : null
  }
  const bars = data.filter((p) => p.bar)
  const xs = pts.map((q) => q.x)
  const ys = pts.map((q) => q.y)
  const vertical = el.barDir === 'y'
  let slots: [string, string] | null = null
  if (bars.length > 0) {
    const vals = vertical ? ys : xs
    if (!(vertical ? el.yLog : el.xLog)) vals.push(0)
    if (el.barStack)
      for (let i = 0; bars.some((p) => i < p.points.length); i++) {
        const v = bars.flatMap((p) => p.points.slice(i, i + 1)).map((q) => (vertical ? q.y : q.x))
        vals.push(
          v.filter((u) => u > 0).reduce((a, b) => a + b, 0),
          v.filter((u) => u < 0).reduce((a, b) => a + b, 0)
        )
      }
    // Medio hueco libre a cada lado de la primera y la última barra.
    const at = [...new Set(vertical ? xs : ys)].sort((a, b) => a - b)
    const gaps = at.slice(1).map((v, i) => v - at[i])
    const half = gaps.length > 0 ? Math.min(...gaps) / 2 : 0.5
    if (!(vertical ? el.xLog : el.yLog)) slots = [text(at[0] - half), text(at[at.length - 1] + half)]
  }
  const x = (vertical && slots) || range(xs, el.xLog)
  const y = (!vertical && slots) || range(ys, el.yLog)
  if (!x || !y) return null
  return { xMin: x[0], xMax: x[1], yMin: y[0], yMax: y[1] }
}

/** Cambia la escala de un eje (MUTA). Una escala logarítmica necesita límites positivos: si no lo son, se ajustan. */
export function setLog(el: AxisElement, axis: 'x' | 'y', log: boolean): void {
  const [k, lo, hi] = axis === 'x' ? (['xLog', 'xMin', 'xMax'] as const) : (['yLog', 'yMin', 'yMax'] as const)
  el[k] = log
  if (!log || (constValue(el[lo]) ?? 0) > 0) return
  const fit = fitLimits(el)
  const max = constValue(el[hi]) ?? 0
  if (fit && constValue(fit[lo])! > 0) {
    el[lo] = fit[lo]
    if (max <= constValue(fit[lo])!) el[hi] = fit[hi]
  } else if (max > 0) el[lo] = String(Number((max / 1000).toPrecision(3)))
  else [el[lo], el[hi]] = ['0.1', '100']
}

/** Pasa a ejes polares o vuelve de ellos (MUTA). */
export function setPolar(el: AxisElement, polar: boolean): void {
  el.polar = polar
  if (!polar) return
  el.grid = true
  el.w = el.h = Math.min(el.w, el.h)
  if ((constValue(el.yMax) ?? 0) <= 0) el.yMax = '1'
  el.xLabel = el.yLabel = ''
  for (const p of el.plots) if (p.kind !== 'data') p.max = p.min = ''
  el.xTicks = el.yTicks = el.xNames = el.yNames = ''
}

/** Gira las barras: lo que era posición pasa a ser valor (MUTA). */
export function setBarDir(el: AxisElement, dir: 'y' | 'x'): void {
  if (el.barDir === dir) return
  el.barDir = dir
  for (const p of el.plots) if (p.kind === 'data') p.points = p.points.map((q) => ({ x: q.y, y: q.x }))
  ;[el.xMin, el.xMax, el.yMin, el.yMax] = [el.yMin, el.yMax, el.xMin, el.xMax]
  ;[el.xNames, el.yNames] = [el.yNames, el.xNames]
  ;[el.xTicks, el.yTicks] = [el.yTicks, el.xTicks]
  ;[el.xLabel, el.yLabel] = [el.yLabel, el.xLabel]
  ;[el.xLog, el.yLog] = [el.yLog, el.xLog]
}

// ——— Tablas ———

/** Número escrito con punto o coma decimal, o null. */
export function cellNumber(s: string): number | null {
  const t = s.trim().replace(/\s/g, '')
  if (t === '') return null
  // Con punto y coma a la vez, el último es el decimal; el otro separa millares.
  const c = t.lastIndexOf(',')
  const d = t.lastIndexOf('.')
  const plain = c >= 0 && d >= 0 ? (c > d ? t.replaceAll('.', '') : t.replaceAll(',', '')) : t
  const v = Number(plain.replace(',', '.'))
  return Number.isFinite(v) ? v : null
}

/**
 * Mete una tabla pegada en el gráfico de datos `id` (MUTA). Primera columna: posición, número o nombre (los nombres
 * van a las marcas, en 1, 2, 3…). Las demás: valores; cada columna de más es otro gráfico igual. Si la primera fila es
 * una cabecera, da los nombres de la leyenda. Devuelve cuántas filas se han descartado.
 */
export function applyTable(el: AxisElement, id: Id, table: string[][]): number {
  const p = el.plots.find((q) => q.id === id)
  if (!p) return 0
  let rows = table.filter((r) => r.some((c) => c.trim() !== ''))
  const cols = Math.max(...rows.map((r) => r.length))
  if (cols < 2) {
    // Una sola columna: valores en 1, 2, 3…
    rows = rows.map((r, i) => [String(i + 1), ...r])
  }
  const isHead = rows.length > 1 && rows[0].slice(1).every((c) => cellNumber(c) === null)
  const head = isHead ? rows[0] : null
  const body = head ? rows.slice(1) : rows
  const total = body.length
  const good = body.filter((r) => r.slice(1).some((c) => cellNumber(c) !== null))
  const named = good.some((r) => cellNumber(r[0]) === null)
  const flat = p.bar && el.barDir === 'x'
  const points = (c: number): Point[] =>
    good.flatMap((r, i) => {
      const pos = named ? i + 1 : cellNumber(r[0])!
      const v = cellNumber(r[c] ?? '')
      return v === null ? [] : [flat ? { x: v, y: pos } : { x: pos, y: v }]
    })
  if (good.length === 0) return total
  if (named) {
    const names = joinNames(good.map((r) => r[0].trim()))
    if (flat) [el.yNames, el.yTicks] = [names, '']
    else [el.xNames, el.xTicks] = [names, '']
  }
  p.points = points(1)
  if (head?.[1]) p.legend = head[1].trim()
  let at = el.plots.indexOf(p)
  for (let c = 2; c < Math.max(cols, 2); c++) {
    const pts = points(c)
    if (pts.length === 0) continue
    const q = makePlot('data', el.plots.length)
    q.style = { ...p.style, stroke: q.style.stroke, fill: p.style.fill && mixWhite(q.style.stroke!, 20) }
    Object.assign(q, {
      points: pts,
      bar: p.bar,
      mark: p.mark,
      line: p.line,
      smooth: p.smooth,
      legend: head?.[c]?.trim() ?? ''
    })
    el.plots.splice(++at, 0, q)
  }
  return total - good.length
}

/**
 * Escribe una tabla en los datos de `p` a partir de la fila `row` y la columna `key` (MUTA); las filas que falten se
 * añaden. Con dos columnas o más se escriben x e y; con una, solo la de `key`. Devuelve las filas descartadas.
 */
export function pasteAt(p: Plot, row: number, key: 'x' | 'y', table: string[][]): number {
  let at = row
  let lost = 0
  for (const cells of table) {
    const nums = cells.map(cellNumber)
    const two = cells.length > 1 && key === 'x'
    const need = two ? nums.slice(0, 2) : nums.slice(0, 1)
    if (need.includes(null)) {
      lost++
      continue
    }
    const last = p.points[p.points.length - 1]
    const q = p.points[at] ?? { x: last ? last.x + 1 : 1, y: 0 }
    const [a, b] = need as number[]
    p.points[at] = two ? { x: a, y: b } : { ...q, [key]: a }
    at++
  }
  return lost
}

/** Ajusta los límites (MUTA) solo si algún dato o alguna barra se sale de ellos. */
export function showAll(el: AxisElement): void {
  const l = axisLimits(el)
  if (!l) return
  const inside = (x: number, y: number): boolean =>
    el.polar ? Math.abs(y) <= l.y1 : x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1
  const points = el.plots.filter((p) => p.kind === 'data').flatMap((p) => p.points)
  const eps = 1e-6
  const bars = barPlots(el).flatMap((p) => barRects(p, el))
  const cut = bars.some((r) => r.x < -eps || r.x + r.w > el.w + eps || r.y < -eps || r.y + r.h > el.h + eps)
  if (cut || points.some((q) => !inside(q.x, q.y))) Object.assign(el, fitLimits(el))
}
