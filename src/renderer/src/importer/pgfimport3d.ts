// Entorno axis con \addplot3 → ejes 3D editables. Si algo de dentro no se admite, los ejes enteros quedan como código.
import type { Axis3DElement, ColorMap, LegendPos, Plot3, PlotMark, Point, Point3 } from '@/model/types'
import { DEFAULT_STYLE, makeAxis3D, makePlot3 } from '@/model/defaults'
import { DIRS, limits3, type Dir } from '@/model/axis3d'
import { COLORMAPS } from '@/model/colormap'
import { constValue } from '@/math/expr'
import { fit3, MAX_SURF } from '@/math/sample3d'
import type { AxisData, Opt } from './ast'
import { applyOpts, cloneEnv, optPoint, toStyle, type Env } from './env'
import { domainOf, variableOf } from './func'
import { ParseFail } from './lexer'
import { apply, IDENTITY } from './matrix'
import { plainText } from './nodes'
import { parseOpts } from './optparse'
import {
  autoLimits,
  axisLength,
  CYCLE,
  LEGENDS,
  MARKS,
  placeAxis,
  ticks,
  yes,
  type AxisCode,
  type PlotStmt
} from './pgfimport'
import { pgfValue } from './pgfmath'
import { pgfToMath } from './toMath'
import { tr } from '../../../shared/i18n'

/** Cambian la clase de gráfico: sin ellas no sería el mismo. */
const RAW_KEYS =
  /^(contour.*|patch.*|quiver.*|point meta.*|scatter.*|data cs|axis equal|axis equal image|unit vector ratio|[xyz] dir|[xyz]mode|trig format.*|plot box ratio|3d box|[xyz]comb|[xyz]bar.*|ycomb|mesh\/.*|view\/[hv]|[xyz] filter.*|fill between|colorbar .+|colormap access|const plot.*)$/
/** No se notan, o ya son lo que hace la aplicación. */
const SILENT = new Set(
  'compat,scale only axis,clip,set layers,legend cell align,every axis plot post,tick align,name,baseline,z buffer,unbounded coords,axis on top,restrict x to domain,restrict y to domain,restrict z to domain'.split(
    ','
  )
)
const SAMPLE_KEYS = ['domain', 'y domain', 'samples', 'samples y', 'variable', 'variable y', 'smooth']

/** ¿Hay algún gráfico 3D, o una vista que no sea la de frente? */
export function is3d(st: AxisCode): boolean {
  return st.body.some((s) => s.kind === 'plot' && s.three)
}

function dataPoints(d: Extract<AxisData, { kind: 'coords' | 'table' }>): Point3[] {
  let rows = d.kind === 'coords' ? d.pts : d.rows
  const cols: Record<Dir, number> = { x: 0, y: 1, z: 2 }
  if (d.kind === 'table') {
    const head = rows[0]?.every((c) => pgfValue(c) !== null) ? null : rows[0]
    if (head) rows = rows.slice(1)
    for (const o of d.opts) {
      const m = /^([xyz])( index)?$/.exec(o.key)
      if (m) {
        const i = m[2] ? Number(o.value) : (head?.indexOf(o.value ?? '') ?? -1)
        if (!(i >= 0)) throw new ParseFail(tr('La tabla no tiene la columna «{0}».', o.value ?? ''))
        cols[m[1] as Dir] = i
      } else if (!['col sep', 'row sep', 'header'].includes(o.key))
        throw new ParseFail(tr('La opción «{0}» de una tabla no se admite.', o.key))
    }
  }
  return rows.map((r) => {
    const [x, y, z] = DIRS.map((k) => pgfValue(r[cols[k]] ?? '')?.v)
    if (x === undefined || y === undefined || z === undefined)
      throw new ParseFail(tr('Hay puntos sin tres números (x, y, z).'))
    return { x, y, z }
  })
}

interface Made {
  plot: Plot3
  /** No cuenta para la leyenda. */
  forget: boolean
}

function readPlot(st: PlotStmt, base: Env, index: number, notes: Set<string>): Made {
  if (!st.three) throw new ParseFail(tr('Un \\addplot normal dentro de unos ejes 3D no se admite.'))
  if (st.nodes.length > 0) throw new ParseFail(tr('Un gráfico con nodos no se admite.'))
  if (st.closed) throw new ParseFail(tr('Un gráfico 3D cerrado no se admite.'))
  const { data } = st
  if (data.kind === 'fill') throw new ParseFail(tr('Un relleno entre curvas en 3D no se admite.'))
  const env = cloneEnv(base)
  let look: Plot3['look'] | null = null
  let shader: Plot3['shader'] = 'faceted'
  let faceted: string | null = null
  let mark: PlotMark = 'none'
  let line = true
  let forget = false
  const rest: Opt[] = []
  if (st.opts === null || st.plus) {
    const [color, m] = CYCLE[index % CYCLE.length]
    env.look.color = color
    mark = m
  }
  // Para saber si se pide un color o se usa el mapa.
  const COLOR = '#010203'
  const own = env.look.color
  env.look.drawOn = true
  if (st.opts !== null && !st.plus) env.look.color = COLOR
  for (const o of st.opts ?? []) {
    const value = o.value ?? ''
    if (RAW_KEYS.test(o.key)) throw new ParseFail(tr('La opción «{0}» de un gráfico 3D no se admite.', o.key))
    if (o.key === 'surf' || o.key === 'mesh') look = o.key === 'surf' || look === 'surf' ? 'surf' : 'mesh'
    else if (o.key === 'shader') {
      if (value === 'flat' || value === 'flat mean' || value === 'flat corner') shader = 'flat'
      else if (value === 'interp' || value === 'faceted interp') {
        shader = 'interp'
        if (value === 'faceted interp') notes.add(tr('bordes de «shader=faceted interp»'))
      } else if (value !== 'faceted') throw new ParseFail(tr('«shader={0}» no se admite.', value))
    } else if (o.key === 'faceted color') faceted = value
    else if (o.key === 'mark') {
      if (!MARKS[value]) notes.add(`mark=${value}`)
      mark = MARKS[value] ?? '*'
    } else if (o.key === 'no marks' || o.key === 'no markers') mark = 'none'
    else if (o.key === 'only marks') {
      line = false
      if (mark === 'none') mark = '*'
    } else if (o.key === 'forget plot') forget = yes(o.value)
    else if (o.key === 'mark options') {
      if (parseOpts(value).some((m) => !['solid', 'fill', 'draw'].includes(m.key))) notes.add('mark options')
    } else if (o.key === 'mark size' || o.key === 'mark repeat') notes.add(o.key)
    else if (SAMPLE_KEYS.includes(o.key)) env.ext.set(o.key, o.value)
    else if (o.key.startsWith('colormap'))
      throw new ParseFail(tr('Un mapa de colores propio de un gráfico no se admite.'))
    else if (!SILENT.has(o.key) && o.key !== 'sharp plot') rest.push(o)
  }
  applyOpts(env, rest, 'path', notes)
  const { ext } = env
  const v = variableOf(ext, 'x')
  const vy = (ext.get('variable y') ?? 'y').replace(/^\\/, '').trim()
  // `surf ({x}, {y}, {…})` es lo mismo que `surf {…}`.
  let height = data.kind === 'expr' ? data.y : null
  if (look && data.kind === 'param' && data.z !== null) {
    if (data.x.replace(/[\\{}\s]/g, '') === v && data.y.replace(/[\\{}\s]/g, '') === vy) height = data.z
    else throw new ParseFail(tr('Las superficies paramétricas no se admiten.'))
  }
  if (look && height === null) throw new ParseFail(tr('Las superficies dadas por puntos no se admiten.'))
  if (!look && height !== null)
    throw new ParseFail(tr('Una función de dos variables sin «surf» o «mesh» no se admite.'))

  const plot = makePlot3(look ? 'surf' : data.kind === 'param' ? 'curve' : 'data', index)
  const style = toStyle(env.look)
  const chosen = style.stroke === COLOR ? null : style.stroke
  plot.style = { ...style, stroke: chosen, textColor: '#000000', arrowStart: 'none', arrowEnd: 'none' }
  if (look) {
    plot.look = look
    plot.shader = shader
    if (look === 'surf') {
      // El color de la línea no cuenta en las caras: solo el relleno y `faceted color`.
      const solid = env.look.fillOn && style.fill !== COLOR ? style.fill : null
      plot.style.fill = solid
      plot.style.stroke = null
      if (solid !== null) {
        plot.shader = 'faceted'
        const fe = cloneEnv(env)
        if (faceted !== null && faceted !== 'none') {
          applyOpts(fe, [{ key: 'draw', value: faceted }], 'path', notes)
          const edge = toStyle(fe.look).stroke
          plot.style.stroke = edge === solid ? null : edge
        } else if (faceted === null) notes.add(tr('bordes de una superficie con el mapa de colores'))
      } else if (faceted !== null) notes.add('faceted color')
    } else plot.style.fill = null
    if (ext.has('samples y') && ext.get('samples y') !== (ext.get('samples') ?? '25')) notes.add('samples y')
    const { min, max, samples } = domainOf(ext)
    const yd = new Map(ext)
    if (ext.has('y domain')) yd.set('domain', ext.get('y domain')!)
    const y = domainOf(yd)
    ;[plot.min, plot.max, plot.yMin, plot.yMax] = [min, max, y.min, y.max].map((s) => pgfToMath(s))
    plot.samples = Math.min(samples, MAX_SURF)
    if (samples > MAX_SURF) notes.add(tr('samples={0} (como mucho {1})', samples, MAX_SURF))
    plot.exprZ = pgfToMath(height!, v, 'x', 'deg', [vy, 'y'])
    return { plot, forget }
  }
  plot.style.stroke = chosen ?? own ?? '#000000'
  if (plot.style.fill !== null && line) notes.add(tr('relleno de un gráfico'))
  plot.style.fill = null
  plot.line = line
  plot.mark = mark
  plot.smooth = ext.has('smooth')
  if (data.kind === 'coords' || data.kind === 'table') {
    plot.points = dataPoints(data)
    if (plot.points.length === 0) throw new ParseFail(tr('Un gráfico no tiene datos.'))
    return { plot, forget }
  }
  if (data.kind !== 'param' || data.z === null) throw new ParseFail(tr('A una curva en 3D le falta la z.'))
  const { min, max, samples } = domainOf(ext)
  plot.min = pgfToMath(min)
  plot.max = pgfToMath(max)
  plot.samples = samples
  ;[plot.exprX, plot.exprY, plot.exprZ] = [data.x, data.y, data.z].map((s) => pgfToMath(s, v, 't'))
  return { plot, forget }
}

export function importAxis3(st: AxisCode, outer: Env, sets: Opt[]): { el: Axis3DElement; notes: Set<string> } {
  const { m } = outer
  if (st.env !== 'axis') throw new ParseFail(tr('Los gráficos 3D solo se admiten en un entorno axis.'))
  if (m.a !== 1 || m.b !== 0 || m.c !== 0 || m.d !== 1)
    throw new ParseFail(tr('Unos ejes dentro de una figura escalada o girada no se admiten.'))
  const notes = new Set<string>()
  const env = cloneEnv(outer)
  env.m = IDENTITY
  env.ux = { x: 1, y: 0 }
  env.uy = { x: 0, y: 1 }

  const el = makeAxis3D({ x: 0, y: 0 }, 1, 1)
  el.xLabel = el.yLabel = el.zLabel = ''
  el.colormap = 'hot'
  let [w, h] = [null, null] as (number | null)[]
  let at: Point = { x: 0, y: 0 }
  let anchor = 'south west'
  let only = false
  const lim: Record<string, string | null> = {}
  const tick: Record<string, string | undefined> = {}
  const look: Opt[] = []
  const lineStyle: Opt[] = []
  const angle = (s: string): number => {
    const v = pgfValue(s)?.v
    if (v === undefined) throw new ParseFail(tr('No se entiende la vista «{0}».', s))
    return v
  }

  // Los estilos con nombre se desarrollan antes, para ver sus opciones de pgfplots.
  const expand = (opts: Opt[], depth = 0): Opt[] =>
    opts.flatMap((o) => {
      const s = env.styles.get(o.key)
      return s === undefined || depth > 10 ? [o] : expand(parseOpts(s.replaceAll('#1', () => o.value ?? '')), depth + 1)
    })
  for (const o of expand([...sets, ...st.opts])) {
    const { key } = o
    const value = o.value ?? ''
    if (RAW_KEYS.test(key)) throw new ParseFail(tr('La opción «{0}» de unos ejes 3D no se admite.', key))
    const map = /^colormap(?:\/(\w+)| name)$/.exec(key)
    if (key === 'view') {
      const v = /^\s*\{?([^{}]+)\}?\s*\{([^{}]+)\}\s*$/.exec(value)
      if (!v) throw new ParseFail(tr('No se entiende la vista «{0}».', value))
      ;[el.az, el.el] = [angle(v[1]), angle(v[2])]
    } else if (key === 'view/az') el.az = angle(value)
    else if (key === 'view/el') el.el = angle(value)
    else if (map) {
      const name = map[1] ?? value
      if (!Object.hasOwn(COLORMAPS, name)) throw new ParseFail(tr('El mapa de colores «{0}» no se admite.', name))
      el.colormap = name as ColorMap
    } else if (key === 'colormap') throw new ParseFail(tr('Un mapa de colores propio no se admite.'))
    else if (key === 'colorbar') el.colorbar = yes(o.value)
    else if (key === 'hide axis') el.lines = yes(o.value) ? 'none' : el.lines
    else if (key === 'width') w = axisLength(o.value, notes)
    else if (key === 'height') h = axisLength(o.value, notes)
    else if (key === 'scale only axis') only = yes(o.value)
    else if (key === 'at') at = optPoint(env, value)
    else if (key === 'anchor') anchor = value
    else if (/^[xyz]m(in|ax)$/.test(key)) lim[key] = pgfToMath(value)
    else if (SAMPLE_KEYS.includes(key)) env.ext.set(key, o.value)
    else if (key === 'title') el.title = plainText(value)
    else if (/^[xyz]label$/.test(key)) el[`${key[0] as Dir}Label`] = plainText(value)
    else if (/^[xyz]tick(labels)?$/.test(key)) tick[key] = value
    else if (key === 'grid') el.grid = !['none', 'false'].includes(value)
    else if (/^[xyz]?(major|minor)?grids$/.test(key)) el.grid = el.grid || yes(o.value)
    else if (/^axis (lines|[xyz] line)\*?$/.test(key)) {
      const v = value.replace('*', '')
      if (v === 'center' || v === 'middle') el.lines = 'middle'
      else if (v === 'none') el.lines = 'none'
      else if (v === 'box') el.lines = 'box'
      else notes.add(`${key}=${value}`)
    } else if (key === 'legend pos') {
      if (LEGENDS.includes(value)) el.legendPos = value as LegendPos
      else notes.add(`legend pos=${value}`)
    } else if (key === 'axis line style') lineStyle.push(...parseOpts(value))
    else if (key === 'axis background/.style') {
      const bg = cloneEnv(env)
      applyOpts(bg, parseOpts(value), 'ambient', notes)
      el.style.fill = toStyle(bg.look).fill
    } else if (SILENT.has(key)) continue
    else if (/\/\.|style$|^legend |^every |^tick|^[xyz]tick|^minor |^major |^label |^enlarge|^mesh|^surf/.test(key))
      notes.add(key)
    else look.push(o)
  }
  if (!(el.el >= -90 && el.el <= 90)) throw new ParseFail(tr('Una vista de más de 90° de altura no se admite.'))
  applyOpts(env, look, 'ambient', notes)
  const text = toStyle(env.look)
  el.fontSize = env.look.font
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

  const place = placeAxis({ w, h, at, anchor, only }, false)
  el.w = place.w
  el.h = place.h
  el.center = apply(m, place.center)

  // Gráficos y leyenda.
  const plots: Made[] = []
  const legends: string[] = []
  for (const s of st.body) {
    if (s.kind === 'raw') throw new ParseFail(s.reason)
    if (s.kind === 'path') throw new ParseFail(tr('Dibujar dentro de unos ejes no se admite.'))
    const named = plots.filter((p) => !p.forget)
    if (s.kind === 'plot') {
      const made = readPlot(s, env, named.length, notes)
      if (!made.forget) made.plot.legend = legends[named.length] ?? ''
      plots.push(made)
    } else if (s.all)
      s.texts.forEach((t, i) => {
        if (named[i]) named[i].plot.legend = plainText(t)
        else legends[i] = plainText(t)
      })
    else {
      const next = named.find((p) => p.plot.legend === '')
      if (next) next.plot.legend = plainText(s.texts[0])
    }
  }
  el.plots = plots.map((p) => p.plot)

  // Límites sin escribir: los de los datos, sin margen.
  if (DIRS.some((k) => lim[`${k}min`] === undefined || lim[`${k}max`] === undefined)) {
    const vals: Record<Dir, number[]> = { x: [], y: [], z: [] }
    for (const p of el.plots)
      if (p.kind === 'surf') {
        vals.x.push(constValue(p.min)!, constValue(p.max)!)
        vals.y.push(constValue(p.yMin)!, constValue(p.yMax)!)
      }
    // Primero x e y, para poder calcular después las alturas.
    Object.assign(el, { xMin: '-1000000', xMax: '1000000', yMin: '-1000000', yMax: '1000000' })
    const curves = fit3({ ...el, plots: el.plots.filter((p) => p.kind !== 'surf') }, false)
    for (const k of ['x', 'y'] as const) {
      if (curves) vals[k].push(constValue(curves[`${k}Min`]!)!, constValue(curves[`${k}Max`]!)!)
      const [lo, hi] = autoLimits(vals[k], lim[`${k}min`] ?? null, lim[`${k}max`] ?? null, false, 0)
      ;[el[`${k}Min`], el[`${k}Max`]] = [lo, hi]
    }
    const all = fit3(el, false)
    if (all?.zMin) vals.z.push(constValue(all.zMin)!, constValue(all.zMax!)!)
    ;[el.zMin, el.zMax] = autoLimits(vals.z, lim.zmin ?? null, lim.zmax ?? null, false, 0)
  } else for (const k of DIRS) [el[`${k}Min`], el[`${k}Max`]] = [lim[`${k}min`]!, lim[`${k}max`]!]
  if (!limits3(el)) throw new ParseFail(tr('Los límites de los ejes no son válidos.'))

  // Dominio igual que los ejes: se deja automático.
  for (const p of el.plots) {
    if (p.kind !== 'surf') continue
    if (constValue(p.min) === constValue(el.xMin)) p.min = ''
    if (constValue(p.max) === constValue(el.xMax)) p.max = ''
    if (constValue(p.yMin) === constValue(el.yMin)) p.yMin = ''
    if (constValue(p.yMax) === constValue(el.yMax)) p.yMax = ''
  }
  for (const k of DIRS) {
    const src = tick[`${k}tick`]
    const labels = tick[`${k}ticklabels`]
    if (src === undefined) {
      if (labels !== undefined) notes.add(`${k}ticklabels`)
      continue
    }
    const points = el.plots.find((p) => p.kind === 'data')?.points ?? []
    const t = ticks(src, labels, [...new Set(points.map((q) => q[k]))])
    if (t.names !== '') notes.add(`${k}ticklabels`)
    el[`${k}Ticks`] = t.list
  }
  return { el, notes }
}
