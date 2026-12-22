// Coordenadas, nodos y operaciones de los caminos.
import type { Coord, CoordBody, NodeSpec, PathOp, PlotData } from './ast'
import { clean, Cursor, ParseFail, splitTop, unbrace } from './lexer'
import { readOpts } from './optparse'
import { tr } from '../../../shared/i18n'

/** Interior de una coordenada, sin sus paréntesis. */
export function coordBody(src: string): CoordBody {
  let s = clean(src)
  // "{(0,1)} |- b": cada parte puede llevar sus llaves o paréntesis.
  s = unbrace(s)
  if (s.startsWith('(') && s.endsWith(')')) return coordBody(s.slice(1, -1))
  if (/^intersection\b/.test(s)) throw new ParseFail(tr('Las intersecciones no se admiten.'))
  if (s.startsWith('$')) {
    const end = s.lastIndexOf('$')
    if (end === 0) throw new ParseFail(tr('Falta cerrar «$» en una coordenada.'))
    return { kind: 'calc', src: s.slice(1, end).trim() }
  }
  const cs = /^([a-z][a-z ]*) cs:(.*)$/s.exec(s)
  if (cs) return { kind: 'cs', system: cs[1], src: cs[2].trim() }
  for (const op of ['|-', '-|']) {
    const parts = splitTop(s, op)
    if (parts.length !== 2) continue
    const [a, b] = parts.map(coordBody)
    return op === '|-' ? { kind: 'perp', x: a, y: b } : { kind: 'perp', x: b, y: a }
  }
  const xy = splitTop(s, ',')
  if (xy.length > 2) throw new ParseFail(tr('Las coordenadas en 3D no se admiten.'))
  if (xy.length === 2) return { kind: 'xy', x: unbrace(xy[0]), y: unbrace(xy[1]) }
  const polar = splitTop(s, ':')
  if (polar.length === 2) return { kind: 'polar', angle: unbrace(polar[0]), radius: unbrace(polar[1]) }
  if (s === '' || polar.length > 2 || /[$\\{}]/.test(s))
    throw new ParseFail(tr('No se entiende la coordenada ({0}).', s))
  const dot = s.indexOf('.')
  if (dot < 0) return { kind: 'name', name: s, anchor: null }
  return { kind: 'name', name: s.slice(0, dot).trim(), anchor: s.slice(dot + 1).trim() }
}

export function atCoord(c: Cursor): boolean {
  return c.peek() === '(' || c.peek() === '+'
}

/** Coordenada siguiente: `(1,2)`, `+(1,0)`, `++(30:2)`, `([yshift=1cm]a.north)`. */
export function readCoord(c: Cursor): Coord {
  const rel = c.eat('++') ? '++' : c.eat('+') ? '+' : ''
  const g = c.group('(')
  if (g === null)
    throw new ParseFail(
      c.end ? tr('Falta una coordenada al final.') : tr('Falta una coordenada antes de «{0}».', c.rest())
    )
  const inner = new Cursor(g)
  const opts = readOpts(inner)
  return { rel, opts, ...coordBody(g.slice(inner.i)) }
}

/** Lo que sigue a `node` o `coordinate`: `[opts] (nombre) at (x,y) {texto}` en cualquier orden. */
export function readNode(c: Cursor, isCoordinate: boolean): NodeSpec {
  const node: NodeSpec = { opts: [], name: null, at: null, text: null }
  for (;;) {
    const ch = c.peek()
    if (ch === '[') node.opts.push(...readOpts(c))
    else if (ch === '(') node.name = clean(c.group('(')!)
    else if (c.eatWord('at')) node.at = readCoord(c)
    else break
  }
  if (isCoordinate) return node
  const text = c.group('{')
  if (text === null) throw new ParseFail(tr('Falta el texto de un nodo: {…}.'))
  node.text = clean(text)
  return node
}

function readNodes(c: Cursor): NodeSpec[] {
  const out: NodeSpec[] = []
  for (;;) {
    if (c.eatWord('node')) out.push(readNode(c, false))
    else if (c.eatWord('coordinate')) out.push(readNode(c, true))
    else return out
  }
}

/** Contenido de `(1cm and 2cm)` o `(1)`. */
function radii(src: string): [string, string] {
  const m = splitTop(clean(src), ' and ').map(unbrace)
  if (m.length > 2 || m[0] === '') throw new ParseFail(tr('No se entiende el radio ({0}).', clean(src)))
  return [m[0], m[1] ?? m[0]]
}

export function readPlotData(c: Cursor): PlotData {
  if (c.eatWord('coordinates')) {
    const inner = new Cursor(c.need('{', tr('la lista de coordenadas')))
    const pts: Coord[] = []
    while (!inner.end) pts.push(readCoord(inner))
    return { kind: 'coords', pts }
  }
  const g = c.group('(')
  if (g === null) throw new ParseFail(tr('Este tipo de plot no se admite: «{0}».', c.rest()))
  const xy = splitTop(clean(g), ',')
  if (xy.length !== 2) throw new ParseFail(tr('Un plot necesita dos expresiones: (x, y).'))
  return { kind: 'expr', x: unbrace(xy[0]), y: unbrace(xy[1]) }
}

const UNSUPPORTED: Record<string, string> = {
  parabola: tr('parábolas (parabola)'),
  sin: tr('tramos «sin»'),
  cos: tr('tramos «cos»'),
  svg: tr('caminos svg'),
  let: tr('operaciones «let»'),
  foreach: tr('«foreach» dentro de un camino'),
  child: tr('árboles (child)'),
  decorate: tr('decoraciones'),
  graph: 'grafos (graph)'
}

/** Operaciones hasta el final o el `;`. */
export function readOps(c: Cursor): PathOp[] {
  const ops: PathOp[] = []
  while (!c.end && !c.eat(';')) {
    const ch = c.peek()
    if (ch === '(' || ch === '+') {
      ops.push({ op: 'move', to: readCoord(c) })
      continue
    }
    if (ch === '[') {
      ops.push({ op: 'opts', opts: readOpts(c) })
      continue
    }
    if (c.eat('..')) {
      const nodesBefore = readNodes(c)
      if (c.eatWord('cycle')) {
        ops.push({ op: 'cycle', how: '..', nodes: nodesBefore })
        continue
      }
      if (!c.eatWord('controls')) throw new ParseFail(tr('Tras «..» falta «controls».'))
      const c1 = readCoord(c)
      const c2 = c.eatWord('and') ? readCoord(c) : null
      if (!c.eat('..')) throw new ParseFail(tr('Falta «..» tras los puntos de control.'))
      const nodes = [...nodesBefore, ...readNodes(c)]
      if (c.eatWord('cycle')) throw new ParseFail(tr('Una curva cerrada con «cycle» no se admite.'))
      ops.push({ op: 'curve', c1, c2, to: readCoord(c), nodes })
      continue
    }
    const how = (['--', '-|', '|-'] as const).find((h) => c.eat(h))
    if (how) {
      if (c.eatWord('plot')) {
        ops.push({ op: 'plot', opts: readOpts(c), data: readPlotData(c), joined: true })
        continue
      }
      const nodes = readNodes(c)
      if (c.eatWord('cycle')) ops.push({ op: 'cycle', how, nodes })
      else ops.push({ op: 'line', how, to: readCoord(c), nodes })
      continue
    }
    const word = c.peekWord()
    const from = c.i
    if (word === '') throw new ParseFail(tr('No se entiende «{0}».', c.rest()))
    c.i += word.length
    switch (word) {
      case 'node':
        ops.push({ op: 'node', node: readNode(c, false) })
        break
      case 'pic':
        ops.push({ op: 'pic', node: readNode(c, false) })
        break
      case 'coordinate':
        ops.push({ op: 'node', node: readNode(c, true) })
        break
      case 'rectangle': {
        const nodes = readNodes(c)
        ops.push({ op: 'rect', to: readCoord(c), nodes })
        break
      }
      case 'circle':
      case 'ellipse': {
        // Con opciones no hay radio entre paréntesis: lo que siga es otra coordenada.
        const opts = readOpts(c)
        const g = opts.length > 0 ? null : c.group('(')
        const [rx, ry] = g === null ? [null, null] : radii(g)
        ops.push({ op: 'circle', opts, rx, ry })
        break
      }
      case 'arc': {
        const opts = readOpts(c)
        const g = opts.length > 0 ? null : c.group('(')
        if (g === null) {
          ops.push({ op: 'arc', opts, start: null, end: null, rx: null, ry: null })
          break
        }
        const parts = splitTop(clean(g), ':')
        if (parts.length !== 3) throw new ParseFail(tr('No se entiende el arco ({0}).', clean(g)))
        const [rx, ry] = radii(parts[2])
        ops.push({ op: 'arc', opts, start: unbrace(parts[0]), end: unbrace(parts[1]), rx, ry })
        break
      }
      case 'grid': {
        const opts = readOpts(c)
        ops.push({ op: 'grid', opts, to: readCoord(c) })
        break
      }
      case 'to':
      case 'edge': {
        const opts = readOpts(c)
        const nodes = readNodes(c)
        if (c.eatWord('cycle')) ops.push({ op: 'cycle', how: 'to', nodes })
        else {
          const to = readCoord(c)
          ops.push(
            word === 'to'
              ? { op: word, opts, to, nodes }
              : { op: word, opts, to, nodes, src: clean(c.s.slice(from, c.i)) }
          )
        }
        break
      }
      case 'plot':
        ops.push({ op: 'plot', opts: readOpts(c), data: readPlotData(c), joined: false })
        break
      default:
        throw new ParseFail(
          UNSUPPORTED[word] ? tr('No se admiten {0}.', UNSUPPORTED[word]) : tr('No se conoce la operación «{0}».', word)
        )
    }
  }
  return ops
}
