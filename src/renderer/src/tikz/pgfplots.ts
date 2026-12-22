import type { AxisElement, Plot, Style } from '@/model/types'
import {
  axisLimits,
  axisTicks,
  hasLegend,
  joinNames,
  nearPoints,
  NO_TICKS,
  plotGeom,
  polarRadius,
  type Limits,
  type TickSet
} from '@/model/axis'
import { barPlots, barWidth, between, closesDown, plotOrder } from '@/model/plots'
import { exprToTikz } from '@/math/toTikz'
import { fmt, texText } from './fmt'
import type { ColorNamer } from './color'
import { nodeStyle, pathStyle } from './options'
import type { ElementCode } from './nodes'
import { coord } from './funcs'

/** Valores por defecto de pgfplots: no se escriben. */
export const PGF_SAMPLES = 25
export const PGF_DOMAIN = '-5:5'

/** Cifras de un dato: suficientes para cualquier figura, sin arrastrar errores de coma flotante. */
export function dataNum(v: number): string {
  return String(Number(v.toPrecision(7)) + 0)
}

/** Texto como valor de una opción: entre llaves si lleva algo más que letras, cifras y fórmulas sencillas. */
export function value(text: string): string {
  const t = texText(text)
  return /^[\w$^\\]+$/.test(t) ? t : `{${t}}`
}

export function constant(src: string): string {
  return exprToTikz(src, '', 'pgfplots') ?? src
}

export function lineOpts(style: Style, colors: ColorNamer, d: number): string[] {
  return pathStyle({ ...style, fill: null }, colors, d).opts
}

/** Un `\addplot` a medio hacer: el dominio y los puntos pueden acabar en las opciones de los ejes. */
interface PlotCode {
  opts: string[]
  domain: string | null
  samples: number | null
  tail: string[]
  body: string
  legend: string
  /** Órdenes que van antes (el eje horizontal como borde de un relleno). */
  before?: string
}

/** Un gráfico: un `\addplot` por tramo (casi siempre uno). Solo el último va a la leyenda. */
function plotCodes(
  p: Plot,
  el: AxisElement,
  l: Limits,
  colors: ColorNamer,
  d: number,
  legend: boolean,
  paths: Map<string, string>
): PlotCode[] {
  const target = el.polar ? 'polar' : 'pgfplots'
  if (p.kind === 'between') return betweenCode(p, el, l, colors, d, legend, paths)
  const grouped = barPlots(el).length > 0
  if (p.kind === 'data' && p.bar) {
    if (!barPlots(el).includes(p)) return []
    const pts = p.points.map((q) => `(${dataNum(q.x)},${dataNum(q.y)})`)
    const name = legend ? texText(p.legend.trim()) : ''
    const tail = legend && name === '' ? ['forget plot'] : []
    const { opts } = pathStyle(p.style, colors, d)
    return [{ opts, domain: null, samples: null, tail, body: `coordinates {${pts.join(' ')}}`, legend: name }]
  }
  const g = plotGeom(p, el)
  if (!g || g.pieces.length === 0 || p.style.stroke === null) return []
  if (!p.line && p.mark === 'none') return []
  const filled = p.line && p.style.fill !== null
  const opts = filled ? pathStyle(p.style, colors, d).opts : lineOpts(p.style, colors, d)
  if (!p.line) opts.unshift('only marks')
  // Una línea entre barras tiene que decir que no lo es.
  if (grouped) {
    if (el.barStack) opts.push('stack plots=false')
    if (p.line && !p.smooth) opts.push('sharp plot')
    if (legend && p.legend.trim() !== '') opts.push('line legend')
  }
  const path = paths.get(p.id)
  if (path) opts.push(`name path=${path}`)
  if (p.mark !== 'none') {
    opts.push(`mark=${p.mark}`)
    const mo = p.line && p.style.dash !== 'solid' ? ['solid'] : []
    // El relleno del área no es el de las marcas.
    if (filled && p.mark.endsWith('*')) mo.push(`fill=${colors.name(p.style.stroke)}`)
    if (mo.length > 0)
      opts.push(mo.length === 1 && mo[0] === 'solid' ? 'mark options=solid' : `mark options={${mo.join(', ')}}`)
  }
  const smooth = p.smooth && p.line ? ['smooth'] : []
  const name = legend ? texText(p.legend.trim()) : ''
  const codes: PlotCode[] = []
  const close = filled && closesDown(p, el) ? ' \\closedcycle' : ''
  if (p.kind === 'data') {
    const pts = nearPoints(p, l, el).map((q) => `(${dataNum(q.x)},${dataNum(q.y)})`)
    codes.push({
      opts,
      domain: null,
      samples: null,
      tail: smooth,
      body: `coordinates {${pts.join(' ')}}${close}`,
      legend: ''
    })
  } else {
    const v = p.kind === 'param' ? 't' : 'x'
    const y = exprToTikz(p.exprY, v, v === 't' ? 'pgfplots' : target)!
    let x = v === 't' ? exprToTikz(p.exprX, v, 'pgfplots')! : ''
    if (v === 't' && el.polar) x = `deg(${x})`
    const body = (v === 't' ? `(${coord(x)}, ${coord(y)})` : `{${y}}`) + close
    if (v === 't') opts.push('variable=t')
    const turn = el.polar && v === 'x'
    const end = (t: number, src: string, whole: number): string =>
      turn ? fmt((t * 180) / Math.PI, 4) : t === whole ? constant(src) : fmt(t, 6)
    const [lo, hi] = el.polar ? ['0', '2*pi'] : [el.xMin, el.xMax]
    for (const s of g.pieces) {
      const domain = `${end(s.a, p.min || lo, g.min)}:${end(s.b, p.max || hi, g.max)}`
      codes.push({ opts, domain, samples: p.samples, tail: smooth, body, legend: '' })
    }
  }
  codes[codes.length - 1].legend = name
  // pgfplots reparte los nombres por orden: lo que no lleva nombre no debe contar.
  return legend ? codes.map((c) => (c.legend === '' ? { ...c, tail: [...c.tail, 'forget plot'] } : c)) : codes
}

/** `\addplot[fill=blue!20] fill between[of=p1 and p2, soft clip={domain=0:1}];` */
function betweenCode(
  p: Plot,
  el: AxisElement,
  l: Limits,
  colors: ColorNamer,
  d: number,
  legend: boolean,
  paths: Map<string, string>
): PlotCode[] {
  const b = between(p, el)
  if (typeof b === 'string' || p.style.fill === null) return []
  const { opts } = pathStyle({ ...p.style, stroke: null, fill: '#000000' }, colors, d)
  opts.unshift(`fill=${colors.name(p.style.fill)}`)
  const name = legend ? texText(p.legend.trim()) : ''
  const of = [`of=${paths.get(b.a.id)} and ${paths.get(b.b?.id ?? '')}`]
  if (p.min !== '' || p.max !== '')
    of.push(`soft clip={domain=${constant(p.min || el.xMin)}:${constant(p.max || el.xMax)}}`)
  const y = el.yLog ? constant(el.yMin) : '0'
  const first = b.b === null && !paths.has('drawn')
  if (first) paths.set('drawn', '')
  return [
    {
      opts,
      domain: null,
      samples: null,
      tail: legend && name === '' ? ['forget plot'] : [],
      body: `fill between[${of.join(', ')}]`,
      legend: name,
      before: first
        ? `\\path[name path=${paths.get('')}] (axis cs:${dataNum(l.x0)},${y}) -- (axis cs:${dataNum(l.x1)},${y});`
        : undefined
    }
  ]
}

/** Nombre de cada curva que hace de borde de un relleno: p1, p2… y `eje` para el eje horizontal. */
function pathNames(el: AxisElement): Map<string, string> {
  const out = new Map<string, string>()
  for (const p of el.plots) {
    const b = p.kind === 'between' && p.style.fill !== null ? between(p, el) : ''
    if (typeof b === 'string') continue
    for (const id of [b.a.id, b.b?.id ?? '']) if (!out.has(id)) out.set(id, id === '' ? 'eje' : `p${out.size + 1}`)
  }
  return out
}

/** Valor que comparten todos (al menos dos), o null. */
export function common<T>(vals: (T | null)[]): T | null {
  const real = vals.filter((v): v is T => v !== null)
  return real.length >= 2 && real.every((v) => v === real[0]) ? real[0] : null
}

export function tickOpts(axis: 'x' | 'y' | 'z', src: string, t: TickSet): string[] {
  if (src === '' && !t.custom) return []
  if (src === NO_TICKS || t.ticks.length === 0) return [`${axis}tick=\\empty`]
  const out = [`${axis}tick={${t.ticks.map((k) => (t.custom ? fmt(k.v, 4) : dataNum(k.v))).join(',')}}`]
  if (t.custom) out.push(`${axis}ticklabels={${t.ticks.map((k) => joinNames([texText(k.label)])).join(',')}}`)
  return out
}

/**
 * Ejes de pgfplots con sus gráficos:
 *   \begin{axis}[
 *     scale only axis, width=6cm, height=4cm,      ← caja de los ejes, igual que en el lienzo
 *     xmin=-5, xmax=5, ymin=-2, ymax=2,
 *     xlabel=$x$, ylabel=$y$, grid=major
 *   ]
 *     \addplot[blue, thick, samples=50, smooth] {sin(deg(x))};
 *     \addlegendentry{$\sin x$}
 *   \end{axis}
 * `domain` y `samples` van en los ejes si los comparten todas sus funciones. Oculto o con límites no válidos: null.
 */
export function axisCode(el: AxisElement, colors: ColorNamer, decimals: number): ElementCode | null {
  const l = axisLimits(el)
  if (el.hidden || !l) return null
  const d = decimals
  const cm = (v: number): string => `${fmt(v, d)}cm`
  const r = polarRadius(el)
  const at = { x: el.center.x - (el.polar ? r : el.w / 2), y: el.center.y - (el.polar ? r : el.h / 2) }
  const legend = hasLegend(el)
  const paths = pathNames(el)
  const bars = barPlots(el)
  const plots = plotOrder(el).flatMap((p) => plotCodes(p, el, l, colors, d, legend, paths))
  const domain = common(plots.map((p) => p.domain))
  const samples = common(plots.map((p) => p.samples))

  const box: string[] = []
  if (fmt(at.x, d) !== '0' || fmt(at.y, d) !== '0') box.push(`at={(${cm(at.x)},${cm(at.y)})}`)
  box.push('scale only axis', `width=${cm(el.polar ? 2 * r : el.w)}`)
  if (!el.polar) box.push(`height=${cm(el.h)}`)

  const limits = el.polar ? ['ymin=0'] : [`xmin=${constant(el.xMin)}`, `xmax=${constant(el.xMax)}`]
  if (!el.polar) limits.push(`ymin=${constant(el.yMin)}`)
  limits.push(`ymax=${constant(el.yMax)}`)
  if (!el.polar) {
    if (el.xLog) limits.push('xmode=log')
    if (el.yLog) limits.push('ymode=log')
    // Por defecto, en escala logarítmica las barras y áreas salen del 1.
    const area = (p: Plot): boolean =>
      p.kind === 'data' && p.bar ? false : p.kind !== 'between' && p.kind !== 'param' && p.line && p.style.fill !== null
    if ((bars.length > 0 && (el.barDir === 'y' ? el.yLog : el.xLog)) || (el.yLog && el.plots.some(area)))
      limits.push('log origin=infty')
  }
  if (bars.length > 0) {
    limits.push(`${el.barDir}bar${el.barStack ? ' stacked' : ''}`, `bar width=${cm(barWidth(el, l))}`)
    // Al apilar, pgfplots dibuja en orden inverso y taparía las líneas.
    if (el.barStack && bars.length < el.plots.length) limits.push('reverse stacked plots=false')
  }

  const look: string[] = []
  if (el.lines !== 'box' && !el.polar) look.push(`axis lines=${el.lines}`)
  if (el.title.trim() !== '') look.push(`title=${value(el.title)}`)
  if (el.xLabel.trim() !== '') look.push(`xlabel=${value(el.xLabel)}`)
  if (el.yLabel.trim() !== '') look.push(`ylabel=${value(el.yLabel)}`)
  if (el.grid !== el.polar) look.push(el.grid ? 'grid=major' : 'grid=none')
  look.push(...tickOpts('x', el.xTicks, axisTicks(el, l, 'x')))
  look.push(...tickOpts('y', el.yTicks, axisTicks(el, l, 'y')))
  if (legend && el.legendPos !== 'north east') look.push(`legend pos=${el.legendPos}`)

  const style: string[] = []
  const line = el.style.stroke === null ? ['draw=none'] : lineOpts({ ...el.style, opacity: 1 }, colors, d)
  if (line.length > 0) style.push(`axis line style={${line.join(', ')}}`)
  if (el.style.fill !== null) style.push(`axis background/.style={fill=${colors.name(el.style.fill)}}`)
  style.push(...nodeStyle(el.style, el.fontSize, false, colors, d))

  const shared: string[] = []
  if (domain !== null && domain !== PGF_DOMAIN) shared.push(`domain=${domain}`)
  if (samples !== null && samples !== PGF_SAMPLES) shared.push(`samples=${samples}`)

  const groups = [box, limits, look, style, shared].filter((g) => g.length > 0)
  const env = el.polar ? 'polaraxis' : 'axis'
  const out = [`\\begin{${env}}[`, ...groups.map((g, i) => `  ${g.join(', ')}${i < groups.length - 1 ? ',' : ''}`), ']']
  for (const p of plots) {
    if (p.before) out.push(`  ${p.before}`)
    const opts = [...p.opts]
    if (domain === null && p.domain !== null && p.domain !== PGF_DOMAIN) opts.push(`domain=${p.domain}`)
    if (samples === null && p.samples !== null && p.samples !== PGF_SAMPLES) opts.push(`samples=${p.samples}`)
    // Los corchetes van siempre: sin ellos pgfplots pone su propio color y marcas.
    out.push(`  \\addplot[${[...opts, ...p.tail].join(', ')}] ${p.body};`)
    if (p.legend !== '') out.push(`  \\addlegendentry{${p.legend}}`)
  }
  out.push(`\\end{${env}}`)
  const libs = [...(el.polar ? ['polar'] : []), ...(paths.size > 0 ? ['fillbetween'] : [])]
  return { cmd: '', style: [], geom: [], body: out.join('\n'), libs: [], pgfplots: libs }
}
