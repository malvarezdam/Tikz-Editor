// Entorno axis de pgfplots → ejes editables. Si algo de dentro no se admite, los ejes enteros quedan como código.
import type { AxisElement, Id, LegendPos, Plot, PlotMark, Point } from '@/model/types'
import { DEFAULT_STYLE, makeAxis, makePlot } from '@/model/defaults'
import { axisLimits, joinNames, plotGeom } from '@/model/axis'
import { barWidth } from '@/model/plots'
import { mixWhite } from '@/model/palette'
import { compileExpr, constValue } from '@/math/expr'
import type { AxisData, AxisStmt, Coord, Opt, Stmt } from './ast'
import { applyOpts, CM_PER_PT, cloneEnv, length, optPoint, toStyle, type Env } from './env'
import { ParseFail, splitTop, unbrace } from './lexer'
import { apply, IDENTITY } from './matrix'
import { parseOpts } from './optparse'
import { domainOf, variableOf } from './func'
import { plainText } from './nodes'
import { degToMath, pgfToMath } from './toMath'
import { pgfValue } from './pgfmath'
import { tr } from '../../../shared/i18n'

export type AxisCode = Extract<Stmt, { kind: 'axis' }>
export type PlotStmt = Extract<AxisStmt, { kind: 'plot' }>

/** Tamaño por defecto de pgfplots, en pt; y lo que descuenta para las etiquetas si no hay `scale only axis`. */
const SIZE_PT = { w: 240, h: 207 }
const LABELS_PT = 45
/** Ancho de texto supuesto para `width=\textwidth`, en pt (el de la clase article). */
const TEXT_WIDTH_PT = 345

/** Cambian la clase de gráfico: sin ellas no sería el mismo. */
const RAW_KEYS =
  /^([xy]bar interval|[xy]bar interval stacked|stack plots|area style|log basis [xy]|view|colormap.*|data cs|hide axis|axis equal|axis equal image|unit vector ratio|[xy] dir|date coordinates in|trig format)$/
/** No se notan, o ya son lo que hace la aplicación. */
const SILENT = new Set(
  'compat,scale only axis,clip,set layers,log origin,reverse stacked plots,area legend,axis on top,legend cell align,every axis plot post,tick align,name,baseline'.split(
    ','
  )
)
export const MARKS: Record<string, PlotMark> = {
  none: 'none',
  '*': '*',
  o: 'o',
  square: 'square',
  'square*': 'square*',
  triangle: 'triangle',
  'triangle*': 'triangle*',
  diamond: 'diamond',
  'diamond*': 'diamond*',
  x: 'x',
  '+': '+'
}
export const LEGENDS = ['north east', 'north west', 'south east', 'south west', 'outer north east']
/** Ciclo de estilos de pgfplots para los \addplot sin opciones. */
export const CYCLE: [color: string, mark: PlotMark][] = [
  ['#0000ff', '*'],
  ['#ff0000', 'square*'],
  ['#734d26', '*'],
  ['#000000', '+']
]

export const yes = (v: string | null): boolean => v === null || v === 'true'

export function axisLength(src: string | null, notes: Set<string>): number {
  let s = src ?? ''
  if (/\\(text|line|column|h)(width|size)/.test(s)) {
    s = s.replace(
      /([\d.]*)\s*\\(?:text|line|column|h)(?:width|size)/g,
      (_, k: string) => `${k || 1}*${TEXT_WIDTH_PT}pt`
    )
    notes.add(tr('ancho relativo a la página (se ha supuesto un texto de 12,1 cm)'))
  }
  return length(s, CM_PER_PT)
}

/**
 * Marcas en la forma de la aplicación: lista ('' automáticas, 'no' ninguna, o "0, pi/2, pi") y nombres. `data` = valores
 * de `xtick=data`; `turn` = de radianes a la unidad del eje (los ángulos de unos ejes polares van en grados).
 */
export function ticks(
  src: string,
  labels: string | undefined,
  data: number[],
  turn = 1
): { list: string; names: string } {
  const s = src.trim()
  if (s === '\\empty' || s === '') return { list: 'no', names: '' }
  let items = s === 'data' ? data.map(String) : splitTop(s, ',').map((t) => t.trim())
  if (items.length === 0) return { list: '', names: '' }
  const dots = items.indexOf('...')
  if (dots >= 2 && dots === items.length - 2) {
    const [a, b, z] = [items[dots - 2], items[dots - 1], items[dots + 1]].map((t) => pgfValue(t)?.v ?? NaN)
    const n = Math.round((z - b) / (b - a))
    if (!(n > 0 && n < 200)) throw new ParseFail(tr('No se entienden las marcas «{0}».', s))
    items = [
      ...items.slice(0, dots),
      ...Array.from({ length: n }, (_, i) => String(Number((b + (i + 1) * (b - a)).toPrecision(10))))
    ]
  }
  const names = labels === undefined ? null : splitTop(labels, ',').map((t) => unbrace(t))
  let known = true
  const out = items.map((t, i) => {
    // La aplicación escribe π en las etiquetas y el número en `xtick`: se recupera la etiqueta.
    const pi = names?.[i]
      ?.replace(/^\$|\$$/g, '')
      .replace(/\\pi\s*/g, 'pi')
      .replace(/(\d)pi/g, '$1*pi')
      .trim()
    const v = pgfValue(t)?.v
    const w = pi === undefined ? null : constValue(pi)
    if (pi !== undefined && v !== undefined && w !== null && Math.abs(v - w * (/pi/.test(pi) ? turn : 1)) < 1e-3)
      return pi
    if (names) known = false
    return pgfToMath(t)
  })
  if (known || !names) return { list: out.join(', '), names: '' }
  const plain = items.map((t) => pgfToMath(t))
  // 1, 2, 3… es donde van los nombres si no se dice otra cosa.
  const count = plain.length === names.length && plain.every((t, i) => Number(t) === i + 1)
  return { list: count ? '' : plain.join(', '), names: joinNames(names.map(plainText)) }
}

/** Coordenadas con nombre de cada eje: valen 1, 2, 3… */
interface Symbols {
  x: string[] | null
  y: string[] | null
}

/** Puntos de unos datos. */
function dataPoints(d: Extract<AxisData, { kind: 'coords' | 'table' }>, sym: Symbols): Point[] {
  const read = (s: string, names: string[] | null): number => {
    const v = names ? names.indexOf(unbrace(s).trim()) + 1 : pgfValue(s)?.v
    if (!v && (names || v === undefined)) throw new ParseFail(tr('Hay datos que no son números.'))
    return v!
  }
  let rows: string[][]
  let [cx, cy] = [0, 1]
  if (d.kind === 'coords') rows = d.pts
  else {
    rows = d.rows
    const opt = (k: string): string | undefined => d.opts.find((o) => o.key === k)?.value ?? undefined
    const bad = d.opts.find((o) => !['x', 'y', 'x index', 'y index', 'col sep', 'row sep', 'header'].includes(o.key))
    if (bad) throw new ParseFail(tr('La opción «{0}» de una tabla no se admite.', bad.key))
    const isData = (c: string, i: number): boolean =>
      pgfValue(c) !== null || (i < 2 && ((sym.x?.includes(c) || sym.y?.includes(c)) ?? false))
    const head = rows[0]?.every(isData) ? null : rows[0]
    if (head) rows = rows.slice(1)
    const col = (k: string, or: number): number => {
      const byIndex = opt(`${k} index`)
      if (byIndex !== undefined) return Number(byIndex)
      const name = opt(k)
      if (name === undefined) return or
      const i = head?.indexOf(name) ?? -1
      if (i < 0) throw new ParseFail(tr('La tabla no tiene la columna «{0}».', name))
      return i
    }
    cx = col('x', 0)
    cy = col('y', 1)
  }
  return rows.map((r) => ({ x: read(r[cx] ?? '', sym.x), y: read(r[cy] ?? '', sym.y) }))
}

interface Made {
  plot: Plot
  /** No cuenta para la leyenda. */
  forget: boolean
  /** Nombre de su camino (`name path`). */
  path: string | null
  /** `ybar` o `xbar` en sus propias opciones. */
  ownBar?: 'x' | 'y'
}

/** Lo que un gráfico hereda de sus ejes. */
interface Context {
  bars: boolean
  polar: boolean
  sym: Symbols
  paths: Map<string, Id>
}

/** Ciclo de estilos de las barras sin opciones: relleno al 30 %. */
const BAR_CYCLE = ['#0000ff', '#ff0000', '#734d26', '#000000']

/** `fill between[of=A and B, soft clip={domain=0:1}]` */
function readFill(st: PlotStmt, opts: Opt[], base: Env, index: number, ctx: Context, notes: Set<string>): Made {
  if (st.data.kind !== 'fill') throw new ParseFail(tr('No es un relleno.'))
  const env = cloneEnv(base)
  let forget = false
  applyOpts(
    env,
    opts.filter((o) => o.key !== 'forget plot' || ((forget = yes(o.value)), false)),
    'path',
    notes
  )
  const plot = makePlot('between', index)
  for (const o of st.data.opts) {
    if (o.key === 'of') {
      const m = /^(.+?)\s+and\s+(.+)$/.exec((o.value ?? '').trim())
      const ids = m?.slice(1).map((n) => ctx.paths.get(n.trim()))
      if (!ids || ids.includes(undefined))
        throw new ParseFail(tr('Un relleno entre curvas que no están en los ejes no se admite.'))
      // El eje, si está, va el segundo.
      ;[plot.a, plot.b] = ids[0] === '' ? [ids[1]!, ''] : [ids[0]!, ids[1]!]
    } else if (o.key === 'soft clip') {
      const d = parseOpts(o.value ?? '')
      const m = d.length === 1 && d[0].key === 'domain' ? /^(.+?):(.+)$/.exec(d[0].value ?? '') : null
      if (!m) throw new ParseFail(tr('Este recorte de un relleno no se admite.'))
      plot.min = pgfToMath(m[1])
      plot.max = pgfToMath(m[2])
    } else throw new ParseFail(tr('La opción «{0}» de un relleno no se admite.', o.key))
  }
  if (plot.a === '') throw new ParseFail(tr('A un relleno entre curvas le falta de qué curvas es.'))
  const { look } = env
  // Un color suelto (`\addplot[blue!20] fill between…`) es el del relleno.
  look.fillOn = true
  look.drawOn = false
  plot.style = { ...toStyle(look), stroke: null, lineWidth: plot.style.lineWidth, dash: 'solid', textColor: '#000000' }
  return { plot, forget, path: null }
}

function readPlot(st: PlotStmt, base: Env, index: number, ctx: Context, notes: Set<string>): Made {
  if (st.nodes.length > 0) throw new ParseFail(tr('Un gráfico con nodos no se admite.'))
  if (st.data.kind === 'fill') return readFill(st, st.opts ?? [], base, index, ctx, notes)
  const env = cloneEnv(base)
  env.look.drawOn = true
  let mark: PlotMark = 'none'
  let line = true
  let forget = false
  let path: string | null = null
  let ownBar: Made['ownBar']
  const isData = st.data.kind === 'coords' || st.data.kind === 'table'
  // En ejes de barras, todo lo es salvo lo que diga otra cosa.
  const curve = st.opts?.some((o) => ['sharp plot', 'smooth', 'only marks'].includes(o.key))
  for (const o of st.opts ?? []) if (o.key === 'ybar' || o.key === 'xbar') ownBar = o.key[0] as 'x' | 'y'
  const bar = !curve && (ctx.bars || ownBar !== undefined)
  if (bar && !isData) throw new ParseFail(tr('Unas barras calculadas con una función no se admiten.'))
  if (st.opts === null || st.plus) {
    if (bar) {
      env.look.color = BAR_CYCLE[index % BAR_CYCLE.length]
      env.look.fill = mixWhite(env.look.color, 30)
      env.look.fillOn = true
    } else {
      const [color, m] = CYCLE[index % CYCLE.length]
      env.look.color = color
      mark = m
    }
  }
  const rest: Opt[] = []
  for (const o of st.opts ?? []) {
    if (o.key === 'mark') {
      const m = MARKS[o.value ?? '']
      if (!m) notes.add(`mark=${o.value ?? ''}`)
      mark = m ?? '*'
    } else if (o.key === 'no marks' || o.key === 'no markers') mark = 'none'
    else if (o.key === 'only marks') {
      line = false
      if (mark === 'none') mark = '*'
    } else if (o.key === 'forget plot') forget = yes(o.value)
    else if (o.key === 'mark options') {
      if (parseOpts(o.value ?? '').some((m) => !['solid', 'fill', 'draw'].includes(m.key))) notes.add('mark options')
    } else if (o.key === 'name path') path = (o.value ?? '').trim()
    else if (['sharp plot', 'line legend', 'area legend', 'stack plots', 'ybar', 'xbar'].includes(o.key)) continue
    else if (o.key === 'mark size' || o.key === 'mark repeat') notes.add(o.key)
    else rest.push(o)
  }
  applyOpts(env, rest, 'path', notes)
  const plot = makePlot(
    st.data.kind === 'coords' || st.data.kind === 'table' ? 'data' : st.data.kind === 'expr' ? 'y' : 'param',
    index
  )
  plot.style = { ...toStyle(env.look), textColor: '#000000', arrowStart: 'none', arrowEnd: 'none' }
  if (plot.style.fill !== null && line && !bar && st.closed === (ctx.polar || st.data.kind === 'param')) {
    // Sin \closedcycle, el relleno une los extremos de la curva en vez de bajar al eje.
    notes.add(tr('relleno de un gráfico'))
    plot.style.fill = null
  }
  if (!line) plot.style.fill = null
  plot.bar = bar
  plot.mark = bar ? 'none' : mark
  plot.line = line
  plot.smooth = env.ext.has('smooth')
  const { data } = st
  if (data.kind === 'coords' || data.kind === 'table') {
    plot.points = dataPoints(data, ctx.sym)
    if (plot.points.length === 0) throw new ParseFail(tr('Un gráfico no tiene datos.'))
    return { plot, forget, path, ownBar }
  }
  const { min, max, samples } = domainOf(env.ext)
  // Los ángulos de unos ejes polares van en grados; en la aplicación, en radianes.
  const turn = ctx.polar && data.kind === 'expr'
  plot.min = turn ? degToMath(min) : pgfToMath(min)
  plot.max = turn ? degToMath(max) : pgfToMath(max)
  plot.samples = samples
  if (data.kind === 'expr') plot.exprY = pgfToMath(data.y, variableOf(env.ext, 'x'), 'x', ctx.polar ? 'polar' : 'deg')
  else {
    if (data.z !== null) throw new ParseFail(tr('Una curva en 3D necesita \\addplot3.'))
    const v = variableOf(env.ext, 'x')
    plot.exprX = ctx.polar ? degToMath(data.x, v, 't') : pgfToMath(data.x, v, 't')
    plot.exprY = pgfToMath(data.y, v, 't')
  }
  return { plot, forget, path }
}

/** Valores que toma un gráfico en cada eje. */
function extent(p: Plot): { xs: number[]; ys: number[] } {
  if (p.kind === 'between') return { xs: [], ys: [] }
  if (p.kind === 'data') return { xs: p.points.map((q) => q.x), ys: p.points.map((q) => q.y) }
  const v = p.kind === 'param' ? 't' : 'x'
  const y = compileExpr(p.exprY, v)
  const x = p.kind === 'param' ? compileExpr(p.exprX, v) : null
  const [a, b] = [constValue(p.min) ?? -5, constValue(p.max) ?? 5]
  const ts = Array.from({ length: p.samples }, (_, i) => a + ((b - a) * i) / (p.samples - 1))
  const pts = ts
    .map((t) => ({ x: x?.ok ? x.expr.f(t) : t, y: y.ok ? y.expr.f(t) : NaN }))
    .filter((q) => Number.isFinite(q.x) && Number.isFinite(q.y))
  return { xs: pts.map((q) => q.x), ys: pts.map((q) => q.y) }
}

/**
 * Límites automáticos: los de los datos con un 10 % más por cada lado sin límite escrito, como pgfplots. `enlarge` =
 * margen pedido con `enlarge x limits`, que también se aplica a los límites escritos; null = el automático.
 */
export function autoLimits(
  all: number[],
  min: string | null,
  max: string | null,
  log: boolean,
  enlarge: number | null
): [string, string] {
  if (log) {
    // Lo mismo, con los logaritmos.
    const ln = (s: string | null): string | null => (s === null ? null : String(Math.log10(constValue(s) ?? NaN)))
    const vals = all.filter((v) => v > 0).map(Math.log10)
    const [a, b] = autoLimits(vals, ln(min), ln(max), false, enlarge)
    const back = (s: string, given: string | null): string =>
      given !== null && !enlarge ? given : String(Number((10 ** Number(s)).toPrecision(4)))
    return [back(a, min), back(b, max)]
  }
  const vals = all
  let lo = min === null ? Math.min(...vals) : constValue(min)!
  let hi = max === null ? Math.max(...vals) : constValue(max)!
  if (!Number.isFinite(lo)) lo = hi - 1
  if (!Number.isFinite(hi)) hi = lo + 1
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) [lo, hi] = [0, 1]
  if (hi <= lo) [lo, hi] = [min === null ? lo - 1 : lo, max === null ? hi + 1 : hi]
  const pad = (enlarge ?? 0.1) * (hi - lo)
  const text = (v: number): string => String(Number(v.toPrecision(4)) + 0)
  if (enlarge) return [text(lo - pad), text(hi + pad)]
  return [min ?? text(lo - pad), max ?? text(hi + pad)]
}

/** Junta los trozos seguidos de una misma función, que la aplicación separa al exportar una asíntota. */
function joinPieces(list: Made[], el: AxisElement): Made[] {
  const key = (p: Plot): string =>
    JSON.stringify([p.kind, p.style.fill, p.exprX, p.exprY, p.samples, p.smooth, p.line, p.mark, p.style])
  const out: Made[] = []
  for (let i = 0; i < list.length;) {
    let n = 1
    const { plot } = list[i]
    if (plot.kind !== 'data')
      while (list[i + n] && list[i + n - 1].forget === true && key(list[i + n].plot) === key(plot)) n++
    let done = false
    for (; n > 1 && !done; n--) {
      const last = list[i + n - 1]
      const whole = { ...plot, max: last.plot.max, legend: last.plot.legend }
      if (plotGeom(whole, el)?.pieces.length !== n) continue
      out.push({ ...list[i], plot: whole, forget: last.forget })
      i += n
      done = true
    }
    if (!done) out.push(list[i++])
  }
  return out
}

/**
 * Caja de los ejes. Sin `scale only axis`, pgfplots reserva 45 pt para las etiquetas. Con solo ancho o alto, guarda la
 * proporción.
 */
export function placeAxis(
  o: { w: number | null; h: number | null; at: Point; anchor: string; only: boolean },
  polar: boolean
): { w: number; h: number; center: Point } {
  const full = { w: SIZE_PT.w * CM_PER_PT, h: (polar ? SIZE_PT.w : SIZE_PT.h) * CM_PER_PT }
  const minus = o.only ? 0 : LABELS_PT * CM_PER_PT
  let w = (o.w ?? (o.h === null ? full.w : (o.h * full.w) / full.h)) - minus
  let h = (o.h ?? (o.w === null ? full.h : (o.w * full.h) / full.w)) - minus
  // El círculo cabe en la medida más pequeña.
  if (polar) w = h = Math.min(w, h)
  if (w < 0.5 || h < 0.5) throw new ParseFail(tr('Los ejes son demasiado pequeños.'))
  const { anchor, at } = o
  if (!/^(center|(north|south)?( ?(east|west))?)$/.test(anchor) || anchor === '')
    throw new ParseFail(tr('El ancla «{0}» de unos ejes no se admite.', anchor))
  const side = (a: string, b: string): number => (anchor.includes(a) ? 0.5 : anchor.includes(b) ? -0.5 : 0)
  return { w, h, center: { x: at.x + side('west', 'east') * w, y: at.y + side('south', 'north') * h } }
}

export function importAxis(st: AxisCode, outer: Env, sets: Opt[]): { el: AxisElement; notes: Set<string> } {
  const polar = st.env === 'polaraxis'
  const { m } = outer
  if (m.a !== 1 || m.b !== 0 || m.c !== 0 || m.d !== 1)
    throw new ParseFail(tr('Unos ejes dentro de una figura escalada o girada no se admiten.'))
  const notes = new Set<string>()
  const env = cloneEnv(outer)
  env.m = IDENTITY
  env.ux = { x: 1, y: 0 }
  env.uy = { x: 0, y: 1 }

  const el = makeAxis({ x: 0, y: 0 }, 1, 1)
  el.xLabel = el.yLabel = ''
  el.plots = []
  el.polar = polar
  // Los ejes polares llevan rejilla salvo que se diga lo contrario.
  el.grid = polar
  el.xLog = st.env === 'semilogxaxis' || st.env === 'loglogaxis'
  el.yLog = st.env === 'semilogyaxis' || st.env === 'loglogaxis'
  const ctx: Context = { bars: false, polar, sym: { x: null, y: null }, paths: new Map() }
  const enlarge: { x: number | null; y: number | null } = { x: null, y: null }
  let barSize: string | null = null
  let [w, h] = [null, null] as (number | null)[]
  let at: Point = { x: 0, y: 0 }
  let anchor = 'south west'
  let only = false
  const lines: Record<string, string> = {}
  const lim: Record<string, string | null> = { xmin: null, xmax: null, ymin: null, ymax: null }
  const tick: Record<string, string | undefined> = {}
  const look: Opt[] = []
  const lineStyle: Opt[] = []

  // Los estilos con nombre se desarrollan antes, para ver sus opciones de pgfplots.
  const expand = (opts: Opt[], depth = 0): Opt[] =>
    opts.flatMap((o) => {
      const s = env.styles.get(o.key)
      return s === undefined || depth > 10 ? [o] : expand(parseOpts(s.replaceAll('#1', () => o.value ?? '')), depth + 1)
    })
  for (const o of expand([...sets, ...st.opts])) {
    const { key } = o
    const value = o.value ?? ''
    if (RAW_KEYS.test(key)) throw new ParseFail(tr('La opción «{0}» de unos ejes no se admite.', key))
    const em = /^enlarge ?([xy]?) ?limits$/.exec(key)
    const bm = /^([xy])bar( stacked)?$/.exec(key)
    const sm = /^symbolic ([xy]) coords$/.exec(key)
    if (em) {
      const v =
        value === 'false'
          ? 0
          : value === '' || value === 'true'
            ? 0.1
            : value === 'auto'
              ? null
              : (pgfValue(value)?.v ?? NaN)
      if (Number.isNaN(v)) notes.add(`${key}=${value}`)
      else for (const a of ['x', 'y'] as const) if (em[1] === '' || em[1] === a) enlarge[a] = v
    } else if (bm) {
      ctx.bars = true
      el.barDir = bm[1] as 'x' | 'y'
      el.barStack = bm[2] !== undefined
      if (value !== '' && !el.barStack && value !== '2pt') notes.add(tr('separación entre barras'))
    } else if (sm) ctx.sym[sm[1] as 'x' | 'y'] = splitTop(value, ',').map((t) => unbrace(t).trim())
    else if (key === 'bar width' || key === '/pgf/bar width') barSize = value
    else if (key === 'xmode' || key === 'ymode') {
      if (value !== 'log' && value !== 'linear' && value !== 'normal')
        throw new ParseFail(tr('La escala «{0}» no se admite.', value))
      el[key === 'xmode' ? 'xLog' : 'yLog'] = value === 'log'
    } else if (key === 'width') w = axisLength(o.value, notes)
    else if (key === 'height') h = axisLength(o.value, notes)
    else if (key === 'scale only axis') only = yes(o.value)
    else if (key === 'at') at = optPoint(env, value)
    else if (key === 'anchor') anchor = value
    else if (key in lim) lim[key] = pgfToMath(value)
    else if (key === 'domain' || key === 'samples' || key === 'variable') env.ext.set(key, value)
    else if (key === 'smooth') env.ext.set(key, null)
    else if (key === 'title') el.title = plainText(value)
    else if (key === 'xlabel') el.xLabel = plainText(value)
    else if (key === 'ylabel') el.yLabel = plainText(value)
    else if (/^[xy]tick(labels)?$/.test(key)) tick[key] = value
    else if (key === 'grid') el.grid = !['none', 'false'].includes(value)
    else if (/^[xy]?(major|minor)?grids$/.test(key)) el.grid = el.grid || yes(o.value)
    else if (key === 'axis lines' || key === 'axis x line' || key === 'axis y line') {
      const v = value.replace('*', '')
      if (key !== 'axis y line') lines.x = v
      if (key !== 'axis x line') lines.y = v
    } else if (key === 'legend pos') {
      if (LEGENDS.includes(value)) el.legendPos = value as LegendPos
      else notes.add(`legend pos=${value}`)
    } else if (key === 'axis line style') lineStyle.push(...parseOpts(value))
    else if (key === 'axis background/.style') {
      const bg = cloneEnv(env)
      applyOpts(bg, parseOpts(value), 'ambient', notes)
      el.style.fill = toStyle(bg.look).fill
    } else if (SILENT.has(key)) continue
    else if (/\/\.|style$|^legend |^every |^tick|^[xy]tick|^minor |^major |^label /.test(key)) notes.add(key)
    else look.push(o)
  }
  applyOpts(env, look, 'ambient', notes)
  const { look: l } = env
  const text = toStyle(l)
  el.fontSize = l.font
  el.style = { ...DEFAULT_STYLE, fill: el.style.fill, textColor: text.textColor, opacity: text.opacity }
  const le = cloneEnv(env)
  le.look.drawOn = true
  applyOpts(
    le,
    lineStyle.filter((o) => o.key !== '-'),
    'ambient',
    notes
  )
  const ls = toStyle(le.look)
  Object.assign(el.style, { stroke: ls.stroke, lineWidth: ls.lineWidth, dash: ls.dash })

  const place = placeAxis({ w, h, at, anchor, only }, polar)
  el.w = place.w
  el.h = place.h
  el.center = apply(m, place.center)

  const kind = (v: string | undefined): AxisElement['lines'] | null => {
    if (v === undefined || v === 'box') return 'box'
    if (v === 'middle' || v === 'center') return 'middle'
    return v === 'left' || v === 'bottom' ? 'left' : null
  }
  const [lx, ly] = [kind(lines.x), kind(lines.y)]
  if (lx === null || ly === null || lx !== ly) notes.add(tr('líneas de los ejes (axis lines)'))
  el.lines = lx ?? ly ?? 'box'

  // Gráficos y leyenda.
  let plots: Made[] = []
  const legends: string[] = []
  let index = 0
  const horizontals: { name: string; min: string; max: string }[] = []
  for (const s of st.body) {
    if (s.kind === 'raw') throw new ParseFail(s.reason)
    if (s.kind === 'path') {
      horizontals.push(axisPath(s, el.yLog ? lim.ymin : '0'))
      ctx.paths.set(horizontals[horizontals.length - 1].name, '')
      continue
    }
    if (s.kind === 'legend') {
      if (s.all) {
        const named = plots.filter((p) => !p.forget)
        s.texts.forEach((t, i) => {
          if (named[i]) named[i].plot.legend = plainText(t)
          else legends[i] = plainText(t)
        })
      } else {
        // Los nombres se reparten por orden entre los gráficos que cuentan.
        const next = plots.find((p) => !p.forget && p.plot.legend === '')
        if (next) next.plot.legend = plainText(s.texts[0])
      }
      continue
    }
    const made = readPlot(s, env, index, ctx, notes)
    if (made.path !== null) ctx.paths.set(made.path, made.plot.id)
    if (made.ownBar && !ctx.bars) {
      if (plots.some((p) => p.ownBar)) throw new ParseFail(tr('Varios gráficos con sus propias barras no se admiten.'))
      el.barDir = made.ownBar
    }
    if (made.plot.kind === 'between' && made.plot.b === '' && made.plot.min === '') {
      // Un tramo del eje más corto que los ejes hace de dominio.
      const h = horizontals[horizontals.length - 1]
      made.plot.min = h.min
      made.plot.max = h.max
    }
    if (!made.forget) index++
    const k = plots.filter((p) => !p.forget).length
    if (!made.forget && legends[k]) made.plot.legend = legends[k]
    plots.push(made)
  }

  el.plots = plots.map((p) => p.plot)
  const all = el.plots.map(extent)
  const xs = all.flatMap((e) => e.xs)
  const ys = all.flatMap((e) => e.ys)
  const bars = el.plots.filter((p) => p.bar)
  if (el.barStack && bars.length > 0) {
    // Los límites abarcan las barras apiladas.
    const [at, to] = el.barDir === 'y' ? (['y', ys] as const) : (['x', xs] as const)
    bars[0].points.forEach((_, i) => {
      const v = bars.map((p) => p.points[i]?.[at] ?? 0)
      to.push(
        v.filter((u) => u > 0).reduce((a, b) => a + b, 0),
        v.filter((u) => u < 0).reduce((a, b) => a + b, 0)
      )
    })
  }
  if (polar) {
    if (lim.ymin !== null && constValue(lim.ymin) !== 0)
      throw new ParseFail(tr('Unos ejes polares que no empiezan en 0 no se admiten.'))
    if (lim.xmin !== null || lim.xmax !== null)
      throw new ParseFail(tr('Unos ejes polares con parte del círculo no se admiten.'))
    if (el.xLog || el.yLog) throw new ParseFail(tr('Una escala logarítmica en ejes polares no se admite.'))
    ;[, el.yMax] = autoLimits([0, ...ys.map(Math.abs)], '0', lim.ymax, false, null)
  } else {
    ;[el.xMin, el.xMax] = autoLimits(xs, lim.xmin, lim.xmax, el.xLog, enlarge.x)
    ;[el.yMin, el.yMax] = autoLimits(ys, lim.ymin, lim.ymax, el.yLog, enlarge.y)
  }
  if (bars.length > 0) {
    // Un número sin unidad está en unidades de los ejes; sin decir nada, 10 pt.
    const v = barSize === null ? { v: 10 * CM_PER_PT, unit: true } : pgfValue(barSize)
    if (!v) throw new ParseFail(tr('El ancho de barra «{0}» no se admite.', barSize ?? ''))
    const l = axisLimits(el)
    const scale = v.unit || !l ? 1 : el.barDir === 'y' ? el.w / (l.x1 - l.x0) : el.h / (l.y1 - l.y0)
    el.barWidth = v.v * scale
    // Si es el que saldría solo, se deja automático.
    if (l && Math.abs(barWidth({ ...el, barWidth: 0 }, l) - el.barWidth) < 0.006) el.barWidth = 0
  }
  if (!axisLimits(el)) throw new ParseFail(tr('Los límites de los ejes no son válidos.'))
  plots = joinPieces(plots, el)
  for (const { plot } of plots) {
    // Dominio igual que los ejes: se deja automático.
    if (plot.kind !== 'y' && plot.kind !== 'between') continue
    const [lo, hi] = polar ? [0, 2 * Math.PI] : [constValue(el.xMin), constValue(el.xMax)]
    if (plot.min !== '' && constValue(plot.min) === lo) plot.min = ''
    if (plot.max !== '' && constValue(plot.max) === hi) plot.max = ''
  }
  el.plots = plots.map((p) => p.plot)
  for (const a of ['x', 'y'] as const) {
    const sym = ctx.sym[a]
    const [src, labels] = [tick[`${a}tick`], tick[`${a}ticklabels`]]
    const first = el.plots.find((p) => p.kind === 'data')
    const at = sym ? sym.map((_, i) => i + 1) : (first?.points.map((q) => q[a]) ?? [])
    let t = { list: '', names: '' }
    if (sym && labels === undefined && src !== '\\empty') t.names = joinNames(sym.map(plainText))
    else if (src !== undefined || sym) t = ticks(src ?? 'data', labels, at, polar && a === 'x' ? 180 / Math.PI : 1)
    else if (labels !== undefined) notes.add(`${a}ticklabels`)
    if (a === 'x') [el.xTicks, el.xNames] = [t.list, t.names]
    else [el.yTicks, el.yNames] = [t.list, t.names]
  }
  return { el, notes }
}

/**
 * `\path[name path=eje] (axis cs:0,0) -- (axis cs:3,0);`: el eje horizontal, para rellenar hasta él. Lo demás que se
 * dibuja dentro de unos ejes no se admite. `base` = altura del eje.
 */
function axisPath(
  st: Extract<AxisStmt, { kind: 'path' }>,
  base: string | null
): { name: string; min: string; max: string } {
  const fail = new ParseFail(tr('Dibujar dentro de unos ejes no se admite.'))
  const name = st.opts.find((o) => o.key === 'name path')?.value
  const [a, b] = st.ops
  if (st.cmd !== 'path' || !name || st.opts.length > 1 || st.ops.length !== 2 || a.op !== 'move' || b.op !== 'line')
    throw fail
  const xy = (c: Coord): [string, string] => {
    const at = c.kind === 'xy' ? [c.x, c.y] : c.kind === 'cs' && c.system === 'axis' ? splitTop(c.src, ',') : []
    if (at.length !== 2 || c.rel !== '') throw fail
    return [at[0].trim(), at[1].trim()]
  }
  const [p, q] = [xy(a.to), xy(b.to)]
  const y = pgfValue(base ?? '0')?.v
  if (y === undefined || pgfValue(p[1])?.v !== y || pgfValue(q[1])?.v !== y) throw fail
  const end = (s: string, side: string): string => (s === `\\pgfkeysvalueof{/pgfplots/${side}}` ? '' : pgfToMath(s))
  return { name: name.trim(), min: end(p[0], 'xmin'), max: end(q[0], 'xmax') }
}
