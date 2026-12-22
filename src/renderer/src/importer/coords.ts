// Coordenadas del código → puntos del lienzo (cm), con los nodos y coordenadas con nombre ya leídos.
import type { Id, Point } from '@/model/types'
import { borderAt, borderPoint, type NodeShape } from '@/model/anchors'
import { rotatePoint } from '@/model/pathgeom'
import type { Coord, CoordBody } from './ast'
import { applyOpts, cloneEnv, length, polarPoint, userPoint, type Env } from './env'
import { clean, Cursor, ParseFail, scanTop } from './lexer'
import { apply, applyVec, IDENTITY } from './matrix'
import { coordBody } from './paths'
import { pgfValue } from './pgfmath'
import { tr } from '../../../shared/i18n'

/** Un nombre del código. */
export interface Named {
  shape: NodeShape
  /** Elemento al que se puede enganchar un conector; null = coordenada, o nodo dentro de un bloque sin convertir. */
  id: Id | null
  /** Terminal de un símbolo. */
  pin?: string
  /** Anclas propias de un componente de circuitikz. */
  anchors?: Map<string, Point>
  /** Definido en un bloque sin convertir. */
  raw: boolean
  /** Es un nodo (con borde), no una coordenada. */
  node: boolean
}

export type Names = Map<string, Named>

/** Un punto del recorrido. `named` si es un nodo entero, `(a)`: las líneas llegan a su borde. */
export interface Spot {
  p: Point
  named: Named | null
}

const CORNERS: Record<string, [number, number]> = {
  center: [0, 0],
  mid: [0, 0],
  base: [0, 0],
  north: [0, 1],
  south: [0, -1],
  east: [1, 0],
  west: [-1, 0],
  'mid east': [1, 0],
  'mid west': [-1, 0],
  'base east': [1, 0],
  'base west': [-1, 0],
  'north east': [1, 1],
  'north west': [-1, 1],
  'south east': [1, -1],
  'south west': [-1, -1]
}

/** Vector del centro al ancla `name` de un nodo sin girar, o null si no existe. */
export function anchorOffset(s: Pick<NodeShape, 'kind' | 'hw' | 'hh'>, name: string): Point | null {
  if (Object.hasOwn(CORNERS, name)) {
    const [x, y] = CORNERS[name]
    const k = s.kind === 'ellipse' && x !== 0 && y !== 0 ? Math.SQRT1_2 : 1
    return { x: x * s.hw * k, y: y * s.hh * k }
  }
  const deg = pgfValue(name)
  return deg ? borderAt({ kind: s.kind, center: { x: 0, y: 0 }, hw: s.hw, hh: s.hh }, deg.v) : null
}

export function anchorPoint(n: Named, name: string): Point {
  const own = n.anchors?.get(name)
  if (own) return own
  const o = anchorOffset(n.shape, name)
  if (!o) throw new ParseFail(tr('El ancla «{0}» no se admite.', name))
  const c = n.shape.center
  return rotatePoint({ x: c.x + o.x, y: c.y + o.y }, c, n.shape.rot ?? 0)
}

export function lookup(names: Names, name: string): Named {
  const n = names.get(name)
  if (!n) throw new ParseFail(tr('No se conoce el nodo «{0}».', name))
  return n
}

/** Punto donde una línea que va hacia `toward` toca a `s`. */
export function edgeOf(s: Spot, toward: Point): Point {
  return s.named?.node ? borderPoint(s.named.shape, toward) : s.p
}

function bodySpot(b: CoordBody, env: Env, names: Names): Spot {
  switch (b.kind) {
    case 'xy':
      return { p: apply(env.m, userPoint(env, b.x, b.y)), named: null }
    case 'polar':
      return { p: apply(env.m, polarPoint(env, b.angle, b.radius)), named: null }
    case 'name': {
      const n = lookup(names, b.name)
      if (b.anchor !== null) return { p: anchorPoint(n, b.anchor), named: null }
      return { p: n.shape.center, named: n }
    }
    case 'perp':
      return { p: { x: bodySpot(b.x, env, names).p.x, y: bodySpot(b.y, env, names).p.y }, named: null }
    case 'calc':
      return { p: calc(b.src, env, names), named: null }
    case 'cs':
      throw new ParseFail(tr('Las coordenadas «{0} cs» no se admiten aquí.', b.system))
  }
}

/** Punto de una coordenada. `last` = punto desde el que cuentan las relativas (+ y ++). */
export function resolve(c: Coord, env: Env, names: Names, last: Point): Spot {
  let s: Spot
  if (c.rel !== '') {
    if (c.kind !== 'xy' && c.kind !== 'polar')
      throw new ParseFail(tr('Una coordenada relativa a un nodo no se admite.'))
    const v = c.kind === 'xy' ? userPoint(env, c.x, c.y) : polarPoint(env, c.angle, c.radius)
    const d = applyVec(env.m, v)
    s = { p: { x: last.x + d.x, y: last.y + d.y }, named: null }
  } else s = bodySpot(c, env, names)
  if (c.opts.length > 0) {
    if (c.opts.some((o) => !/^(x|y)?shift$/.test(o.key)))
      throw new ParseFail(tr('La opción «{0}» en una coordenada no se admite.', c.opts[0].key))
    const e = cloneEnv(env)
    e.m = IDENTITY
    applyOpts(e, c.opts, 'path', new Set())
    const d = applyVec(env.m, { x: e.m.e, y: e.m.f })
    s = { p: { x: s.p.x + d.x, y: s.p.y + d.y }, named: null }
  }
  return s
}

/** Librería calc: sumas de puntos `factor*(p)`, con modificadores `!0.5!(b)`, `!1cm!30:(b)` y `!(c)!(b)`. */
function calc(src: string, env: Env, names: Names): Point {
  const c = new Cursor(src)
  const point = (): Point => {
    const g = c.group('(')
    if (g === null) throw new ParseFail(tr('No se entiende el cálculo «{0}».', src))
    return bodySpot(coordBody(g), env, names).p
  }
  /** Trozo de código hasta `stop`, fuera de paréntesis. */
  const until = (stop: string): string => {
    const at = scanTop(src, c.i, (i) => stop.includes(src[i]))
    const s = clean(src.slice(c.i, at))
    c.i = at
    return s
  }
  let sum = null as Point | null
  while (!c.end) {
    const sign = c.eat('-') ? -1 : (c.eat('+'), 1)
    let k = sign
    if (c.peek() !== '(') {
      const f = pgfValue(until('(').replace(/\*\s*$/, ''))
      if (!f) throw new ParseFail(tr('No se entiende el cálculo «{0}».', src))
      k *= f.v
    } else {
      // "(1+2)*(a)": un paréntesis seguido de * es un factor.
      const save = c.i
      const g = c.group('(')!
      if (c.eat('*')) k *= pgfValue(g)?.v ?? NaN
      else c.i = save
    }
    // Un punto escrito con números es un vector si no es el primero.
    const start = c.i
    let p = point()
    if (sum && /^\(\s*[^A-Za-z]/.test(src.slice(start))) p = { x: p.x - env.m.e, y: p.y - env.m.f }
    while (c.eat('!')) {
      if (c.peek() === '(') {
        // Proyección de (q) sobre la recta p–r.
        const q = point()
        if (!c.eat('!')) throw new ParseFail(tr('No se entiende el cálculo «{0}».', src))
        const r = point()
        const d = { x: r.x - p.x, y: r.y - p.y }
        const t = ((q.x - p.x) * d.x + (q.y - p.y) * d.y) / (d.x * d.x + d.y * d.y)
        p = { x: p.x + t * d.x, y: p.y + t * d.y }
        continue
      }
      const amount = until('!')
      const f = pgfValue(amount)
      if (!f || !c.eat('!')) throw new ParseFail(tr('No se entiende el cálculo «{0}».', src))
      let rot = 0
      if (c.peek() !== '(') {
        const deg = pgfValue(until(':'))
        if (!deg || !c.eat(':')) throw new ParseFail(tr('No se entiende el cálculo «{0}».', src))
        rot = deg.v
      }
      const q = rotatePoint(point(), p, rot)
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      const t = f.unit ? length(amount, 1) / d : f.v
      p = { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }
    }
    sum = { x: (sum?.x ?? 0) + k * p.x, y: (sum?.y ?? 0) + k * p.y }
  }
  if (!sum || !Number.isFinite(sum.x) || !Number.isFinite(sum.y))
    throw new ParseFail(tr('No se entiende el cálculo «{0}».', src))
  return sum
}
