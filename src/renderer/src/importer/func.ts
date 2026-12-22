// `plot` de TikZ → función, o línea con sus puntos.
import type { CurveElement, FuncElement, LineElement, Point } from '@/model/types'
import { makeCurve, makeFunc, makeLine } from '@/model/defaults'
import { FUNC_SAMPLES } from '@/model/props'
import type { Coord, PathOp } from './ast'
import { number, userPoint, type Env } from './env'
import { ParseFail } from './lexer'
import { apply } from './matrix'
import { evalPgf, parsePgf } from './pgfmath'
import { pgfToMath } from './toMath'
import { tr } from '../../../shared/i18n'

export type PlotOp = Extract<PathOp, { op: 'plot' }>

/** Dominio y puntos de las opciones, con los valores por defecto de TikZ. */
export function domainOf(ext: Env['ext']): { min: string; max: string; samples: number } {
  const m = /^(.+?):(.+)$/s.exec(ext.get('domain') ?? '-5:5')
  if (!m) throw new ParseFail(tr('No se entiende el dominio «{0}».', ext.get('domain') ?? ''))
  const samples = ext.has('samples') ? Math.round(number(ext.get('samples'))) : 25
  return { min: m[1].trim(), max: m[2].trim(), samples: Math.min(Math.max(samples, FUNC_SAMPLES[0]), FUNC_SAMPLES[1]) }
}

export function variableOf(ext: Env['ext'], or: string): string {
  return (ext.get('variable') ?? or).replace(/^\\/, '').trim()
}

/** La función editable, o null si hay que dibujarla por puntos (girada, o con algo que la aplicación no calcula). */
export function plotFunc(op: PlotOp, env: Env): FuncElement | null {
  if (op.data.kind !== 'expr') return null
  const { m, ux, uy, ext } = env
  const sx = m.a * ux.x
  const sy = m.d * uy.y
  if (m.b !== 0 || m.c !== 0 || ux.y !== 0 || uy.x !== 0 || sx <= 0 || sy <= 0) return null
  const v = variableOf(ext, 'x')
  const { min, max, samples } = domainOf(ext)
  try {
    const el = makeFunc({ x: m.e, y: m.f })
    const param = op.data.x.replace(/[{}\s]/g, '') !== `\\${v}`
    el.mode = param ? 'param' : 'y'
    if (param) el.exprX = pgfToMath(op.data.x, v, 't')
    el.exprY = pgfToMath(op.data.y, v, param ? 't' : 'x')
    el.min = pgfToMath(min)
    el.max = pgfToMath(max)
    el.samples = samples
    el.smooth = ext.has('smooth')
    el.scaleX = sx
    el.scaleY = sy
    return el
  } catch (e) {
    if (e instanceof ParseFail) return null
    throw e
  }
}

/** Con más puntos que estos, una curva suave se deja como línea: no se nota y es una sola figura. */
const MANY = 15
/** `smooth` de TikZ: distancia de los controles, como fracción de la que hay entre los puntos vecinos. */
const TENSION = 0.2775 * 0.5

export function plotPoints(
  op: PlotOp,
  env: Env,
  point: (c: Coord) => Point,
  notes: Set<string>
): (LineElement | CurveElement)[] {
  let pts: Point[]
  const { ext } = env
  if (op.data.kind === 'coords') pts = op.data.pts.map(point)
  else {
    const v = variableOf(ext, 'x')
    const { min, max, samples } = domainOf(ext)
    const [a, b] = [number(min), number(max)]
    const [fx, fy] = [parsePgf(op.data.x), parsePgf(op.data.y)]
    pts = Array.from({ length: samples }, (_, i) => {
      const at = { [v]: a + ((b - a) * i) / (samples - 1) }
      const [x, y] = [evalPgf(fx, at), evalPgf(fy, at)]
      const src = (r: { v: number; unit: boolean }): string => `${r.v.toFixed(8)}${r.unit ? 'cm' : ''}`
      return apply(env.m, userPoint(env, src(x), src(y)))
    })
    notes.add(tr('una función que la aplicación no puede calcular: se ha dibujado con sus puntos'))
  }
  if (pts.length < 2 || pts.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))
    throw new ParseFail(tr('Este plot no tiene puntos que se puedan dibujar.'))
  if (!ext.has('smooth') || pts.length === 2 || pts.length > MANY) return [makeLine(pts)]
  const k = ext.has('tension') ? 0.2775 * number(ext.get('tension')) : TENSION
  const dir = (i: number): Point => {
    if (i === 0 || i === pts.length - 1) return { x: 0, y: 0 }
    return { x: k * (pts[i + 1].x - pts[i - 1].x), y: k * (pts[i + 1].y - pts[i - 1].y) }
  }
  return pts.slice(1).map((b, i) => {
    const a = pts[i]
    const [d, e] = [dir(i), dir(i + 1)]
    return { ...makeCurve(a, b), c1: { x: a.x + d.x, y: a.y + d.y }, c2: { x: b.x - e.x, y: b.y - e.y } }
  })
}
