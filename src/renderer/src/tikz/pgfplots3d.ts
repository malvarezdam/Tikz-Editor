import type { Axis3DElement, Plot3 } from '@/model/types'
import { hasLegend } from '@/model/axis'
import { DIRS, limits3, ticks3, viewOf, type Limits3 } from '@/model/axis3d'
import { exprToTikz } from '@/math/toTikz'
import { curveOf, metaRange, reach, surfaceOf, usesMap } from '@/math/sample3d'
import { fmt, texText } from './fmt'
import type { ColorNamer } from './color'
import { nodeStyle, strokeOptions } from './options'
import type { ElementCode } from './nodes'
import { coord } from './funcs'
import { common, constant, dataNum, lineOpts, PGF_DOMAIN, PGF_SAMPLES, tickOpts, value } from './pgfplots'

interface PlotCode {
  opts: string[]
  /** `domain=…` y, si es distinto, `y domain=…`. */
  domain: string[]
  samples: number | null
  tail: string[]
  body: string
  legend: string
}

/** Lo que se sale demasiado o no existe no se dibuja, y la superficie se corta ahí. */
function cuts(holes: boolean, far: readonly ('x' | 'y' | 'z')[], l: Limits3): string[] {
  if (!holes) return []
  const limits = far.map((k) => {
    const [a, b] = reach(l[k])
    return `restrict ${k} to domain=${dataNum(a)}:${dataNum(b)}`
  })
  return [...limits, 'unbounded coords=jump']
}

function surfCode(p: Plot3, el: Axis3DElement, l: Limits3, colors: ColorNamer, d: number): PlotCode | null {
  const s = surfaceOf(p, el)
  if (!s || !s.z.some((row) => row.some((v) => v !== null))) return null
  const { fill, stroke } = p.style
  const opts: string[] = [p.look]
  if (p.look === 'mesh') {
    if (stroke !== null) opts.push(colors.name(stroke))
  } else if (fill !== null) opts.push(`fill=${colors.name(fill)}`, `faceted color=${colors.name(stroke ?? fill)}`)
  else if (p.shader !== 'faceted') opts.push(`shader=${p.shader}`)
  opts.push(...strokeOptions(p.style, d))
  if (p.style.opacity !== 1) opts.push(`opacity=${fmt(p.style.opacity, d)}`)
  const span = (a: string, b: string): string => `${constant(a)}:${constant(b)}`
  const x = span(p.min || el.xMin, p.max || el.xMax)
  const y = span(p.yMin || el.yMin, p.yMax || el.yMax)
  const domain = [x === PGF_DOMAIN ? '' : `domain=${x}`, y === x ? '' : `y domain=${y}`]
  return {
    opts,
    domain: domain.filter((o) => o !== ''),
    samples: p.samples,
    tail: cuts(s.holes, s.far ? ['z'] : [], l),
    body: `{${exprToTikz(p.exprZ, 'x', s.holes ? 'holes' : 'pgfplots', 'y')}}`,
    legend: ''
  }
}

function curveCode(p: Plot3, el: Axis3DElement, l: Limits3, colors: ColorNamer, d: number): PlotCode | null {
  const g = curveOf(p, el)
  if (!g || g.pieces.length === 0 || p.style.stroke === null || (!p.line && p.mark === 'none')) return null
  const opts = lineOpts(p.style, colors, d)
  if (!p.line) opts.unshift('only marks')
  if (p.mark !== 'none') opts.push(`mark=${p.mark}`)
  if (p.mark !== 'none' && p.line && p.style.dash !== 'solid') opts.push('mark options=solid')
  const tail = p.smooth && p.line ? ['smooth'] : []
  if (p.kind === 'data') {
    const pts = g.pieces.flat().map((q) => `(${dataNum(q.x)},${dataNum(q.y)},${dataNum(q.z)})`)
    return { opts, domain: [], samples: null, tail, body: `coordinates {${pts.join(' ')}}`, legend: '' }
  }
  const [x, y, z] = [p.exprX, p.exprY, p.exprZ].map((s) => coord(exprToTikz(s, 't', g.holes ? 'holes' : 'pgfplots')!))
  // `samples y=0`: una curva, no una rejilla de puntos.
  opts.push('variable=t', 'samples y=0', `domain=${constant(p.min)}:${constant(p.max)}`)
  if (p.samples !== PGF_SAMPLES) opts.push(`samples=${p.samples}`)
  tail.push(...cuts(g.holes, g.far, l))
  return { opts, domain: [], samples: null, tail, body: `(${x}, ${y}, ${z})`, legend: '' }
}

/**
 * Ejes 3D de pgfplots con sus gráficos:
 *   \begin{axis}[
 *     scale only axis, width=7cm, height=6cm, view={40}{30},     ← la vista, si no es la de siempre
 *     xmin=-3, xmax=3, ymin=-3, ymax=3, zmin=-1, zmax=1,
 *     xlabel=$x$, ylabel=$y$, zlabel=$z$, colormap/viridis
 *   ]
 *     \addplot3[surf, domain=-3:3] {sin(deg(x))*cos(deg(y))};
 *   \end{axis}
 */
export function axis3dCode(el: Axis3DElement, colors: ColorNamer, decimals: number): ElementCode | null {
  const l = limits3(el)
  if (el.hidden || !l) return null
  const d = decimals
  const cm = (v: number): string => `${fmt(v, d)}cm`
  const at = { x: el.center.x - el.w / 2, y: el.center.y - el.h / 2 }
  const legend = hasLegend(el)
  const plots = el.plots.flatMap((p) => {
    const c = p.kind === 'surf' ? surfCode(p, el, l, colors, d) : curveCode(p, el, l, colors, d)
    if (!c) return []
    c.legend = texText(p.legend.trim())
    // pgfplots reparte los nombres por orden: lo que no lleva nombre no debe contar.
    if (legend && c.legend === '') c.tail.push('forget plot')
    return [c]
  })
  const surfs = el.plots.filter((p) => p.kind === 'surf').length
  const domain = common(plots.map((p) => (p.samples === null ? null : p.domain.join(', '))))
  // Un dominio en los ejes pasaría también a las curvas, que escriben el suyo.
  const alone = surfs > 1 && !el.plots.some((p) => p.kind === 'curve')
  const share = alone && domain !== null

  const samples = alone ? common(plots.map((p) => p.samples)) : null

  const box: string[] = []
  if (fmt(at.x, d) !== '0' || fmt(at.y, d) !== '0') box.push(`at={(${cm(at.x)},${cm(at.y)})}`)
  box.push('scale only axis', `width=${cm(el.w)}`, `height=${cm(el.h)}`)
  const view = [fmt(el.az, d), fmt(el.el, d)]
  if (view[0] !== '25' || view[1] !== '30') box.push(`view={${view[0]}}{${view[1]}}`)

  const limits = DIRS.flatMap((k) => [`${k}min=${constant(el[`${k}Min`])}`, `${k}max=${constant(el[`${k}Max`])}`])

  const look: string[] = []
  if (el.lines === 'none') look.push('hide axis')
  else if (el.lines === 'middle') look.push('axis lines=center')
  if (el.title.trim() !== '') look.push(`title=${value(el.title)}`)
  if (el.lines !== 'none') {
    for (const k of DIRS) if (el[`${k}Label`].trim() !== '') look.push(`${k}label=${value(el[`${k}Label`])}`)
    if (el.grid) look.push('grid=major')
    const v = viewOf(el)
    for (const k of DIRS) if (el[`${k}Ticks`] !== '') look.push(...tickOpts(k, el[`${k}Ticks`], ticks3(el, l, k, v)))
  }
  const map = usesMap(el)
  if (map && el.colormap !== 'hot') look.push(`colormap/${el.colormap}`)
  if (el.colorbar && map && metaRange(el)) look.push('colorbar')
  if (legend && el.legendPos !== 'north east') look.push(`legend pos=${el.legendPos}`)

  const style: string[] = []
  const line = el.style.stroke === null ? ['draw=none'] : lineOpts({ ...el.style, opacity: 1 }, colors, d)
  if (line.length > 0 && el.lines !== 'none') style.push(`axis line style={${line.join(', ')}}`)
  if (el.style.fill !== null && el.lines !== 'none')
    style.push(`axis background/.style={fill=${colors.name(el.style.fill)}}`)
  style.push(...nodeStyle(el.style, el.fontSize, false, colors, d))

  const shared: string[] = []
  if (share && domain !== '') shared.push(domain!)
  if (samples !== null && samples !== PGF_SAMPLES) shared.push(`samples=${samples}`)

  const groups = [box, limits, look, style, shared].filter((g) => g.length > 0)
  const out = ['\\begin{axis}[', ...groups.map((g, i) => `  ${g.join(', ')}${i < groups.length - 1 ? ',' : ''}`), ']']
  for (const p of plots) {
    const opts = [...p.opts, ...(share ? [] : p.domain)]
    if (samples === null && p.samples !== null && p.samples !== PGF_SAMPLES) opts.push(`samples=${p.samples}`)
    out.push(`  \\addplot3[${[...opts, ...p.tail].join(', ')}] ${p.body};`)
    if (legend && p.legend !== '') out.push(`  \\addlegendentry{${p.legend}}`)
  }
  out.push('\\end{axis}')
  return { cmd: '', style: [], geom: [], body: out.join('\n'), libs: [], pgfplots: [] }
}
