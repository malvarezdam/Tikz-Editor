// Árbol del código TikZ → elementos editables. Cada orden se convierte entera o queda como bloque de código `raw`.
import type { ConnectorElement, Element, Id, LineElement, Point, SymbolElement } from '@/model/types'
import {
  makeArc,
  makeConnector,
  makeCurve,
  makeDot,
  makeEllipse,
  makeGrid,
  makeLine,
  makeRaw,
  makeRect
} from '@/model/defaults'
import { BEND_DEG, borderAt, LOOSENESS_K, type NodeShape } from '@/model/anchors'
import { bezierPoint, lerp } from '@/model/pathgeom'
import { funcGeom } from '@/model/funcgeom'
import { NAME_RE } from '@/model/names'
import { normalizeDeg } from '@/model/props'
import { nodeShape, round6 } from '@/model/geom'
import { labelSpot, nearestPin, symbolDef } from '@/symbols/symbol'
import { readSymbol } from './symbols'
import { isPart, packageOpts, placeBipole, placePart, usesCircuitikz } from './circuitikz'
import type { Coord, NodeSpec, Opt, PathOp, PathStmt, Stmt } from './ast'
import { modelColor, parseColor } from './colors'
import { edgeOf, resolve, type Named, type Names, type Spot } from './coords'
import { applyEvery, applyOpts, CM_PER_PT, cloneEnv, length, number, rootEnv, toStyle, type Env } from './env'
import { plotFunc, plotPoints, type PlotOp } from './func'
import type { ImageLookup } from './images'
import { ParseFail } from './lexer'
import { apply, applyVec, invert, parts } from './matrix'
import { buildNode, newGroup, planNode, roughMeasure, type Measure, type NodePlan } from './nodes'
import { coordBody } from './paths'
import { parseTikz } from './parser'
import { importAxis } from './pgfimport'
import { importAxis3, is3d } from './pgfimport3d'
import { tr } from '../../../shared/i18n'

export interface ImportOptions {
  measure?: Measure
  /** Nombres de nodo que ya usa el dibujo. */
  taken?: Iterable<string>
  /** Imágenes que ya se tienen. */
  images?: ImageLookup
  /** Qué figura, si el código tiene varias. */
  picture?: number
}

export interface ImportResult {
  elements: Element[]
  /** Órdenes que han quedado como bloque de código. */
  raws: { line: number; reason: string; src: string }[]
  /** Ajustes que no se han podido aplicar. */
  notes: string[]
  /** Archivos de \includegraphics que no se tienen. */
  missing: string[]
  /** Cuántas figuras (tikzpicture) hay en el código. */
  pictures: number
}

interface Label {
  plan: NodePlan
  /** Punto y dirección (grados) del tramo donde va. */
  at: Point
  deg: number
}

type Seg = { labels: Label[] } & (
  | { k: 'line'; a: Point; b: Point }
  | { k: 'curve'; a: Point; c1: Point; c2: Point; b: Point }
  | { k: 'arc'; a: Point; b: Point; c: Point; r: number; start: number; end: number }
)
interface Sub {
  segs: Seg[]
  closed: boolean
  /** Une dos nodos: será un conector. */
  link?: {
    from: Id
    to: Id
    fromPin?: string
    toPin?: string
    route: 'straight' | 'hv' | 'vh' | 'bend left' | 'bend right'
  }
}

const EPS = 1e-6

function same(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4
}

function angle(a: Point, b: Point): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
}

function polar(p: Point, deg: number, r: number): Point {
  const t = (deg * Math.PI) / 180
  return { x: p.x + r * Math.cos(t), y: p.y + r * Math.sin(t) }
}

/** Ancla de una etiqueta con `auto`, a la izquierda del sentido `deg` (reglas de TikZ). */
function autoAnchor(deg: number, side: 'left' | 'right'): string {
  const t = ((deg + (side === 'right' ? 180 : 0)) * Math.PI) / 180
  const [x, y] = [Math.cos(t), Math.sin(t)]
  if (x > 0.05) return y > 0.05 ? 'south east' : y < -0.05 ? 'south west' : 'south'
  if (x < -0.05) return y > 0.05 ? 'north east' : y < -0.05 ? 'north west' : 'north'
  return y > 0 ? 'east' : 'west'
}

/** Punto y dirección de un tramo en `t` (0 a 1). */
function along(s: Seg, t: number): { p: Point; deg: number } {
  if (s.k === 'line') return { p: lerp(s.a, s.b, t), deg: angle(s.a, s.b) }
  if (s.k === 'curve') {
    const at = (u: number): Point => bezierPoint(s.a, s.c1, s.c2, s.b, u)
    return { p: at(t), deg: angle(at(Math.max(t - 0.01, 0)), at(Math.min(t + 0.01, 1))) }
  }
  const a = s.start + (s.end - s.start) * t
  return { p: polar(s.c, a, s.r), deg: a + (s.end > s.start ? 90 : -90) }
}

class Importer {
  readonly out: Element[] = []
  readonly raws: ImportResult['raws'] = []
  readonly notes = new Set<string>()
  readonly names: Names = new Map()
  /** Nombre del código → nombre en el dibujo, si cambia. */
  readonly renamed = new Map<string, string>()
  private readonly used: Set<string>
  /** Definiciones de color y de pgfplots, para los bloques sin convertir. */
  private readonly colorSrc = new Map<string, string>()
  private readonly pgfSets: Opt[] = []

  constructor(
    private readonly measure: Measure,
    taken: Iterable<string>,
    private readonly libs: string[]
  ) {
    this.used = new Set(taken)
  }

  run(body: Stmt[], env: Env): void {
    for (const st of body) {
      const known = new Set(this.names.keys())
      const count = this.out.length
      try {
        this.stmt(st, env)
      } catch (e) {
        if (!(e instanceof ParseFail)) throw e
        // La orden queda entera como código: lo que nombra ya no es un elemento al que engancharse.
        this.out.length = count
        for (const [k, n] of this.names) if (!known.has(k)) Object.assign(n, { id: null, raw: true })
        this.raw(st.src, e.message, st.line, env)
      }
    }
  }

  private stmt(st: Stmt, env: Env): void {
    switch (st.kind) {
      case 'raw':
        if (/^\\useasboundingbox/.test(st.src)) return
        throw new ParseFail(st.reason)
      case 'color': {
        const c = st.model === null ? parseColor(st.spec, env.colors) : modelColor(st.model, st.spec)
        this.colorSrc.set(st.name, st.src.replace(/;$/, ''))
        if (c === null) this.notes.add(`color ${st.name}`)
        else env.colors.set(st.name, c)
        return
      }
      case 'set':
        if (st.target === 'tikz') this.ambient(env, st.opts)
        else this.pgfSets.push(...st.opts)
        return
      case 'scope': {
        const inner = cloneEnv(env)
        this.ambient(inner, st.opts)
        this.run(st.body, inner)
        return
      }
      case 'axis': {
        const res = is3d(st) ? importAxis3(st, env, this.pgfSets) : importAxis(st, env, this.pgfSets)
        for (const n of res.notes) this.notes.add(n)
        this.out.push(res.el)
        return
      }
      case 'path':
        return this.path(st, env)
    }
  }

  ambient(env: Env, opts: Opt[]): void {
    applyOpts(env, opts, 'ambient', this.notes)
    env.look.drawOn = env.look.fillOn = false
    env.trail = [...env.trail, ...opts]
  }

  // ——— Bloques sin convertir ———

  private raw(src: string, reason: string, line: number, env: Env): void {
    let code = src
    // Coordenadas y nodos que nombra y que en el dibujo ya no existen con ese nombre.
    const defs: string[] = []
    for (const [name, n] of this.names) {
      const re = new RegExp(
        `(\\(\\s*|\\bof=?\\s*|=\\s*)${name.replace(/[^\w\s]/g, '\\$&')}(?=\\s*[).,\\]]|\\s*[|-]{2})`,
        'g'
      )
      if (n.raw || n.anchors || !re.test(code)) continue
      const to = this.renamed.get(name)
      if (n.id !== null) {
        if (to !== undefined) code = code.replace(re, `$1${to}`)
      } else if (!n.node) {
        const c = n.shape.center
        defs.push(`\\coordinate (${name}) at (${Number(c.x.toFixed(4))},${Number(c.y.toFixed(4))});`)
      }
    }
    // Las patas de un componente ya convertido pasan a ser coordenadas.
    for (const [name, n] of this.names) {
      if (!n.anchors) continue
      const re = new RegExp(
        `(\\(\\s*|[|-]{2}\\s*)${name.replace(/[^\w\s]/g, '\\$&')}(?:\\.([^)|]+?))?(?=\\s*(?:\\)|\\|-|-\\|))`,
        'g'
      )
      const used: string[] = []
      code = code.replace(re, (all, pre: string, anchor = 'center') => {
        const p = n.anchors!.get(anchor)
        if (!p) return all
        if (!used.includes(anchor)) {
          used.push(anchor)
          const k = `${name}-p${used.length}`
          defs.push(`\\coordinate (${k}) at (${Number(p.x.toFixed(4))},${Number(p.y.toFixed(4))});`)
        }
        return `${pre}${name}-p${used.indexOf(anchor) + 1}`
      })
    }
    const head: string[] = []
    // De atrás adelante: un color puede estar definido a partir de otro anterior.
    // El exportador llama c1, c2… a sus colores: los del bloque no deben salir de él.
    let clash = false
    let seen = `${code} ${env.trail.map(optSrc).join(' ')}`
    for (const [name, def] of [...this.colorSrc].reverse()) {
      if (!new RegExp(`\\b${name}\\b`).test(seen)) continue
      head.unshift(def)
      clash ||= /^c\d+$/.test(name)
      seen += ` ${def}`
    }
    if (/\\begin\{\w*axis\}/.test(code) && this.pgfSets.length > 0)
      head.push(`\\pgfplotsset{${this.pgfSets.map(optSrc).join(', ')}}`)
    const opts = usedOpts(env.trail, code)
    const block = opts.length > 0 ? `\\begin{scope}[${opts.map(optSrc).join(', ')}]\n  ${code}\n\\end{scope}` : code
    const flat = src.replace(/\s+/g, ' ')
    const el = makeRaw(
      this.whereIs(src, env),
      (clash ? ['\\begin{scope}', ...head, ...defs, block, '\\end{scope}'] : [...head, ...defs, block]).join('\n'),
      flat.length > 20 ? `${flat.slice(0, 19)}…` : flat,
      reason,
      this.libs
    )
    this.out.push(el)
    this.raws.push({ line, reason, src: flat })
  }

  /** Dónde cae más o menos un trozo de código: el centro de las coordenadas que se entienden. */
  private whereIs(src: string, env: Env): Point {
    const pts: Point[] = []
    for (const m of src.matchAll(/\(([^()]*)\)/g)) {
      try {
        const b = coordBody(m[1])
        const p = resolve({ rel: '', opts: [], ...b }, env, this.names, { x: 0, y: 0 }).p
        if (Math.abs(p.x) < 100 && Math.abs(p.y) < 100) pts.push(p)
      } catch (e) {
        if (!(e instanceof ParseFail)) throw e
      }
    }
    if (pts.length === 0) return apply(env.m, { x: 0, y: 0 })
    const mid = (v: number[]): number => round6((Math.min(...v) + Math.max(...v)) / 2)
    return { x: mid(pts.map((p) => p.x)), y: mid(pts.map((p) => p.y)) }
  }

  // ——— Nombres ———

  private define(name: string | null, shape: NodeShape, el: Element | null, node: boolean): void {
    if (name === null || name === '') return
    this.names.set(name, { shape, id: el?.id ?? null, raw: false, node })
    if (!el) return
    let n = name.replace(/[^A-Za-z0-9_]/g, '_')
    if (!NAME_RE.test(n)) n = `n${n}`
    const base = n
    for (let k = 2; this.used.has(n); k++) n = `${base}_${k}`
    this.used.add(n)
    el.name = n
    if (n !== name) this.renamed.set(name, n)
    else this.renamed.delete(name)
  }

  /** Crea un nodo y lo registra. Devuelve sus elementos. */
  private node(plan: NodePlan, at: Point, env: Env, anchor?: string): Element[] {
    const { spec } = plan
    if (spec.text === null) {
      // \coordinate: solo un nombre.
      const p = buildNode(plan, at, env, this.names, this.measure, this.notes, anchor).shape
      // Una coordenada no tiene tamaño ni ancla.
      const rel = plan.env.ext.has('place') || spec.at !== null
      const c = rel ? (spec.at ? resolve(spec.at, env, this.names, at).p : p.center) : at
      const center = { x: c.x + (spec.at || !rel ? plan.dx : 0), y: c.y + (spec.at || !rel ? plan.dy : 0) }
      this.define(spec.name, { kind: 'rect', center, hw: 0, hh: 0 }, null, false)
      return []
    }
    const made = buildNode(plan, at, env, this.names, this.measure, this.notes, anchor)
    this.define(spec.name, made.shape, made.el, true)
    return made.el ? [made.el, ...made.extra] : made.extra
  }

  // ——— Caminos ———

  private path(st: PathStmt, outer: Env): void {
    if (st.cmd === 'clip') {
      this.notes.add('recorte (\\clip)')
      return
    }
    if (st.cmd === 'shade' || st.cmd === 'shadedraw' || st.cmd === 'pattern')
      throw new ParseFail(tr('Los degradados y tramas no se admiten.'))
    const env = cloneEnv(outer)
    applyEvery(env, 'every path', 'path', this.notes)
    if (st.cmd === 'draw' || st.cmd === 'filldraw') env.look.drawOn = true
    if (st.cmd === 'fill' || st.cmd === 'filldraw') env.look.fillOn = true
    applyOpts(env, st.opts, 'path', this.notes)
    const from = this.out.length
    const walker = new PathWalker(this, env, st)
    walker.walk()
    // En un circuito, cada cable va por su lado.
    if (walker.circuit) return
    // Las piezas de un mismo camino se seleccionan juntas (los nodos y conectores van por libre).
    const made = this.out
      .slice(from)
      .filter((e) => !['rect', 'ellipse', 'text', 'image', 'symbol', 'connector'].includes(e.type))
    if (made.length > 1) {
      const g = newGroup()
      for (const e of made) e.group = g
    }
  }

  readonly api = {
    push: (...els: Element[]): void => void this.out.push(...els),
    node: (plan: NodePlan, at: Point, env: Env, anchor?: string): Element[] => this.node(plan, at, env, anchor),
    symbol: (name: string | null, el: SymbolElement): void => {
      if (name === null) return
      this.define(name, nodeShape(el)!, el, false)
      this.names.delete(name)
      for (const pin of Object.keys(symbolDef(el).pins)) {
        const key = `${name}-${pin}`
        this.names.set(key, { shape: nodeShape(el, pin)!, id: el.id, raw: false, node: false, pin })
        if (el.name !== name) this.renamed.set(key, `${el.name}-${pin}`)
      }
    },
    /** Componente de circuitikz: su nombre pasa al símbolo y sus patas quedan como anclas. */
    part: (name: string | null, el: SymbolElement | null, named: Named): void => {
      if (name === null || name === '') return
      if (el) this.define(name, named.shape, el, false)
      this.names.set(name, named)
    },
    raw: (src: string, reason: string, line: number, env: Env): void => this.raw(src, reason, line, env)
  }
}

/** Extremos de un conector entre dos sitios con elemento. */
function ends(from: Spot, to: Spot): Omit<NonNullable<Sub['link']>, 'route'> {
  const [a, b] = [from.named!, to.named!]
  return { from: a.id!, to: b.id!, ...(a.pin && { fromPin: a.pin }), ...(b.pin && { toPin: b.pin }) }
}

/** Recorre las operaciones de un camino y crea sus elementos. */
class PathWalker {
  private cur: Spot = { p: { x: 0, y: 0 }, named: null }
  /** Punto desde el que cuentan las coordenadas relativas. */
  private last: Point = { x: 0, y: 0 }
  private start: Spot = this.cur
  private subs: Sub[] = []
  private open: Sub | null = null
  private lastSeg: Seg | null = null
  /** Figuras sueltas (rectángulos, círculos…), en su sitio entre los tramos. */
  private readonly shapes: Element[] = []
  private readonly after: Element[] = []
  private pending: Label[] = []
  /** Puntos de unión de un circuito, encima de todo. */
  private readonly poles: Element[] = []
  circuit = false
  /** Último elemento con etiqueta propia (punto o función), para un `node` que venga justo detrás. */
  private labelled: { el: Element & { text: string; fontSize: string }; anchor: string } | null = null
  /** Último símbolo del camino: un `node` a su lado es su etiqueta. */
  private symbol: SymbolElement | null = null
  /** Código de la última coordenada con nombre, para los `edge`. */
  private startSrc: string | null = null

  constructor(
    private readonly im: Importer,
    private readonly env: Env,
    private readonly st: PathStmt
  ) {}

  walk(): void {
    const plots: PlotOp[] = []
    for (const op of this.st.ops) {
      if (op.op === 'plot') plots.push(op)
      else {
        if (plots.length > 0) this.plots(plots.splice(0))
        this.op(op)
      }
    }
    if (plots.length > 0) this.plots(plots)
    this.finish()
  }

  private move(s: Spot): void {
    this.cur = s
    this.start = s
    this.open = null
  }

  private spot(c: Parameters<typeof resolve>[0], env = this.env): Spot {
    const s = resolve(c, env, this.im.names, this.last)
    if (c.rel !== '+') this.last = s.p
    return s
  }

  private op(op: Exclude<PathOp, { op: 'plot' }>): void {
    if (op.op !== 'node') this.labelled = null
    switch (op.op) {
      case 'move':
        this.startSrc = op.to.kind === 'name' && op.to.anchor === null ? `(${op.to.name})` : null
        return this.move(this.spot(op.to))
      case 'opts':
        return applyOpts(this.env, op.opts, 'path', this.im.notes)
      case 'line':
        return this.line(this.spot(op.to), op.how, op.nodes)
      case 'curve': {
        const from = this.cur
        // Los controles relativos cuentan desde el principio (el primero) y el final (el segundo).
        const c1 = resolve(op.c1, this.env, this.im.names, this.last).p
        const to = this.spot(op.to)
        const c2 = op.c2 ? resolve(op.c2, this.env, this.im.names, to.p).p : c1
        const seg: Seg = { k: 'curve', a: edgeOf(from, c1), c1, c2, b: edgeOf(to, c2), labels: [] }
        return this.add(from, to, [seg], op.nodes)
      }
      case 'to':
        if (!this.bipole(op)) this.to(op.opts, this.spot(op.to), op.nodes)
        return
      case 'edge':
        return this.edge(op)
      case 'cycle':
        return this.cycle(op.how, op.nodes)
      case 'rect':
        return this.rect(op)
      case 'circle':
        return this.circle(op)
      case 'arc':
        return this.arc(op)
      case 'grid':
        return this.grid(op)
      case 'pic':
        this.symbol = readSymbol(op.node, this.env, this.im.names, this.cur.p, this.im.notes)
        this.im.api.symbol(op.node.name, this.symbol)
        this.after.push(this.symbol)
        return
      case 'node': {
        if (op.node.text !== null && isPart(op.node.opts)) return this.part(op.node)
        if (this.symbol && op.node.at && this.symbolLabel(op.node, op.node.at)) return
        const plan = planNode(op.node, this.env, this.im.notes)
        const seg = this.lastSeg
        if (plan.pos !== null && seg) return this.label(plan, seg, plan.pos)
        if (this.labelled && this.inline(plan, this.labelled.anchor, null)) {
          this.setText(this.labelled.el, plan)
          this.labelled = null
          return
        }
        this.after.push(...this.im.api.node(plan, this.cur.p, this.env))
        return
      }
    }
  }

  // ——— Tramos ———

  /** Añade tramos de `from` a `to`; empieza un trozo nuevo si salen del borde de un nodo. */
  private add(from: Spot, to: Spot, segs: Seg[], nodes: PathOpNodes, link?: Sub['link']): void {
    if (!this.open || from.named?.node || link) {
      this.open = { segs: [], closed: false }
      this.subs.push(this.open)
    }
    const real = segs.filter((s) => s.k !== 'line' || !same(s.a, s.b))
    this.open.segs.push(...real)
    if (link) this.open.link = link
    this.cur = to
    const whole = real.length > 0 ? real : segs
    this.lastSeg = whole[whole.length - 1]
    for (const n of nodes) {
      const plan = planNode(n, this.env, this.im.notes)
      // En un codo, la mitad del recorrido es la esquina.
      const t = plan.pos ?? 0.5
      const two = whole.length === 2
      const seg = two && t < 0.5 ? whole[0] : whole[whole.length - 1]
      this.label(plan, seg, two ? (t < 0.5 ? 2 * t : 2 * t - 1) : t, two && t === 0.5)
    }
    if (to.named?.node || link) this.open = null
  }

  private label(plan: NodePlan, seg: Seg, t: number, corner = false): void {
    const { p, deg } = along(seg, t)
    const label = { plan, at: p, deg }
    // Una etiqueta `above` en la mitad puede ser la del propio elemento: se decide al final.
    if ((corner || t === 0.5) && this.inline(plan, 'south', deg) && seg.labels.length === 0) {
      seg.labels.push(label)
      this.pending.push(label)
    } else this.after.push(...this.place(label))
  }

  private place({ plan, at, deg }: Label): Element[] {
    if (plan.env.ext.has('sloped')) {
      const d = normalizeDeg(deg)
      plan.rot = normalizeDeg(plan.rot + (Math.abs(d) > 90 ? d + 180 : d))
    }
    return this.im.api.node(plan, at, this.env, this.auto(plan, deg))
  }

  private auto(plan: NodePlan, deg: number | null): string | undefined {
    const { ext } = plan.env
    if (!ext.has('auto') || ext.get('auto') === 'false' || deg === null) return undefined
    const right = (ext.get('auto') === 'right') !== ext.has('swap')
    return autoAnchor(deg, right ? 'right' : 'left')
  }

  /** ¿Es una etiqueta sencilla que puede ir en el campo de texto del elemento, con el ancla `anchor`? */
  private inline(plan: NodePlan, anchor: string, deg: number | null): boolean {
    const { ext } = plan.env
    const a = plan.anchor ?? this.auto(plan, deg) ?? 'center'
    const plainExt = ['label', 'place', 'text width', 'sloped', 'inner sep', 'inner xsep', 'inner ysep']
    return (
      a === anchor &&
      !plan.shaped &&
      plan.text !== '' &&
      plan.spec.name === null &&
      plan.spec.at === null &&
      plan.rot === 0 &&
      plan.dx === 0 &&
      plan.dy === 0 &&
      !plainExt.some((k) => ext.has(k))
    )
  }

  /** Si el nodo está donde va la etiqueta del símbolo, se la pone. */
  private symbolLabel(spec: NodeSpec, where: Coord): boolean {
    const el = this.symbol!
    const at = this.spot(where).p
    const plan = planNode({ ...spec, at: null }, this.env, this.im.notes)
    const side = (['n', 's', 'e', 'w', 'c'] as const).find((s) => {
      const l = labelSpot({ ...el, side: s })
      return Math.hypot(l.at.x - at.x, l.at.y - at.y) < 0.02 && this.inline(plan, l.anchor, null)
    })
    if (!side || el.text !== '') return false
    el.side = side
    this.setText(el, plan)
    return true
  }

  private setText(el: Element, plan: NodePlan): void {
    if (!('text' in el)) return
    el.text = plan.text
    el.fontSize = plan.env.look.font
    el.style.textColor = toStyle(plan.env.look).textColor
  }

  private line(to: Spot, how: '--' | '-|' | '|-', nodes: PathOpNodes): void {
    const from = this.cur
    const ids = from.named?.id && to.named?.id && from.named.id !== to.named.id
    const linkTo = (route: 'straight' | 'hv' | 'vh'): Sub['link'] => (ids ? { ...ends(from, to), route } : undefined)
    const corner = how === '-|' ? { x: to.p.x, y: from.p.y } : { x: from.p.x, y: to.p.y }
    if (how === '--' || same(corner, from.p) || same(corner, to.p)) {
      const seg: Seg = { k: 'line', a: edgeOf(from, to.p), b: edgeOf(to, from.p), labels: [] }
      return this.add(from, to, [seg], nodes, linkTo('straight'))
    }
    const segs: Seg[] = [
      { k: 'line', a: edgeOf(from, corner), b: corner, labels: [] },
      { k: 'line', a: corner, b: edgeOf(to, corner), labels: [] }
    ]
    this.add(from, to, segs, nodes, linkTo(how === '-|' ? 'hv' : 'vh'))
  }

  /** `to[R=$R_1$]`: un componente de circuitikz y sus cables. false si no lo es. */
  private bipole(op: Extract<PathOp, { op: 'to' }>): boolean {
    const from = this.cur
    const last = this.last
    const to = this.spot(op.to)
    const a = edgeOf(from, to.p)
    const b = edgeOf(to, from.p)
    const res = placeBipole(op.opts, this.env, a, b, this.im.notes)
    if (!res) {
      this.last = last
      return false
    }
    if (op.nodes.length > 0) throw new ParseFail(tr('Un nodo dentro de un componente no se admite.'))
    this.circuit = true
    const wire = ([p, q]: [Point, Point]): void =>
      this.add({ p, named: null }, { p: q, named: null }, [{ k: 'line', a: p, b: q, labels: [] }], [])
    if (res.part || res.open) {
      if (res.wires[0]) wire(res.wires[0])
      this.open = null
      if (res.wires[1]) wire(res.wires[1])
    } else res.wires.forEach(wire)
    this.after.push(...res.els)
    this.poles.push(...res.poles)
    if (res.part) this.im.api.part(res.part.name, res.part.el, res.part.named)
    this.cur = to
    this.lastSeg = null
    return true
  }

  private part(spec: NodeSpec): void {
    const at = spec.at ? resolve(spec.at, this.env, this.im.names, this.cur.p).p : this.cur.p
    const res = placePart(spec, this.env, at, this.im.notes)
    this.circuit = true
    ;(res.el ? this.after : this.poles).push(...res.els)
    this.im.api.part(spec.name, res.el, res.named)
  }

  /** `to[bend left]`, `to[out=…, in=…]`. */
  private to(opts: Opt[], to: Spot, nodes: PathOpNodes, env = this.env): void {
    const e = cloneEnv(env)
    for (const k of ['bend left', 'bend right', 'out', 'in', 'looseness']) e.ext.delete(k)
    applyOpts(e, opts, 'path', this.im.notes)
    const { ext } = e
    const bend = ext.has('bend left') ? 'bend left' : ext.has('bend right') ? 'bend right' : null
    if (bend === null && !ext.has('out') && !ext.has('in')) return this.line(to, '--', nodes)
    const from = this.cur
    const deg = bend === null ? 0 : ext.get(bend) === null ? BEND_DEG : number(ext.get(bend))
    const theta = angle(from.p, to.p)
    const s = bend === 'bend right' ? -deg : deg
    const out = bend === null ? (ext.has('out') ? number(ext.get('out')) : 45) : theta + s
    const into = bend === null ? (ext.has('in') ? number(ext.get('in')) : 135) : theta + 180 - s
    const loose = ext.has('looseness') ? number(ext.get('looseness')) : 1
    const a = from.named?.node ? borderAt(from.named.shape, out) : from.p
    const b = to.named?.node ? borderAt(to.named.shape, into) : to.p
    const k = LOOSENESS_K * loose * Math.hypot(b.x - a.x, b.y - a.y)
    const seg: Seg = { k: 'curve', a, c1: polar(a, out, k), c2: polar(b, into, k), b, labels: [] }
    const ids = from.named?.id && to.named?.id && from.named.id !== to.named.id
    const link: Sub['link'] =
      ids && bend !== null && deg === BEND_DEG && loose === 1 ? { ...ends(from, to), route: bend } : undefined
    this.add(from, to, [seg], nodes, link)
  }

  /** Un `edge` es un camino aparte, que sale del punto actual con sus propias opciones. */
  private edge(op: Extract<PathOp, { op: 'edge' }>): void {
    const { im } = this
    const count = im.out.length
    try {
      const env = cloneEnv(this.env)
      env.look.drawOn = true
      applyEvery(env, 'every edge', 'path', im.notes)
      // Las opciones de recorrido las lee `to`; el resto cambia el aspecto.
      const route = /^(bend left|bend right|out|in|looseness)$/
      applyOpts(
        env,
        op.opts.filter((o) => !route.test(o.key)),
        'path',
        im.notes
      )
      const w = new PathWalker(im, env, { ...this.st, ops: [] })
      w.move(this.cur)
      w.last = this.last
      const to = resolve(op.to, env, im.names, this.last)
      w.to(
        op.opts.filter((o) => route.test(o.key)),
        to,
        op.nodes,
        env
      )
      w.finish()
    } catch (e) {
      if (!(e instanceof ParseFail) || !this.startSrc) throw e
      im.out.length = count
      const opts = this.st.opts.length > 0 ? `[${this.st.opts.map(optSrc).join(', ')}]` : ''
      im.api.raw(`\\path${opts} ${this.startSrc} ${op.src};`, e.message, this.st.line, this.env)
    }
  }

  private cycle(how: string, nodes: PathOpNodes): void {
    const first = this.start
    if (how === '-|' || how === '|-') this.line({ p: first.p, named: null }, how, nodes)
    else if (this.circuit) this.line({ p: first.p, named: null }, '--', nodes)
    else if (first.named?.node || this.cur.named?.node || nodes.length > 0) this.line(first, '--', nodes)
    if (this.open && !this.circuit) {
      this.open.closed = true
      const { segs } = this.open
      const end = segs[segs.length - 1]
      const a = segs[0]?.a
      if (end && a && end.k === 'line' && same(end.b, a) && segs.length > 1 && end.labels.length === 0) segs.pop()
    }
    this.open = null
    this.cur = first
    this.last = first.p
  }

  // ——— Figuras ———

  private ortho(env = this.env): { sx: number; sy: number; rot: number; flip: boolean } {
    const p = parts(env.m)
    if (!p) throw new ParseFail(tr('Una figura inclinada (slant) no se admite.'))
    return p
  }

  private rect(op: Extract<PathOp, { op: 'rect' }>): void {
    const a = this.cur.p
    const b = this.spot(op.to).p
    const inv = invert(this.env.m)
    if (!inv) throw new ParseFail(tr('Esta transformación no se admite.'))
    const { sx, sy, rot } = this.ortho()
    const [p, q] = [apply(inv, a), apply(inv, b)]
    let w = Math.abs(p.x - q.x) * sx
    let h = Math.abs(p.y - q.y) * sy
    let turn = normalizeDeg(rot)
    // Un cuarto de vuelta solo cambia ancho por alto.
    const quarter = Math.round(turn / 90)
    if (Math.abs(turn - 90 * quarter) < EPS) {
      if (quarter % 2 !== 0) [w, h] = [h, w]
      turn = 0
    }
    const c = lerp(a, b, 0.5)
    if (w < EPS || h < EPS) this.shapes.push(this.styled(makeLine([a, b])))
    else {
      const el = this.styled(makeRect(c, w, h))
      el.radius = Math.min(this.env.look.corners, w / 2, h / 2)
      if (turn !== 0) el.rotate = turn
      this.shape(el)
    }
    this.move({ p: b, named: null })
    for (const n of op.nodes) this.after.push(...this.im.api.node(planNode(n, this.env, this.im.notes), c, this.env))
  }

  private shape(el: Element): void {
    if (el.style.stroke !== null || el.style.fill !== null) this.shapes.push(el)
  }

  private styled<T extends Element>(el: T): T {
    el.style = { ...toStyle(this.env.look), arrowStart: 'none', arrowEnd: 'none', textColor: '#000000' }
    return el
  }

  /** Radio en cm en cada eje: los números sin unidad van en los vectores `x` e `y`. */
  private radii(env: Env, rx: string | null, ry: string | null): [number, number] {
    const { ext } = env
    const x = rx ?? ext.get('x radius') ?? ext.get('radius')
    const y = ry ?? ext.get('y radius') ?? ext.get('radius')
    return [
      length(x, Math.hypot(env.ux.x, env.ux.y), tr('medida del radio')),
      length(y, Math.hypot(env.uy.x, env.uy.y), tr('medida del radio'))
    ]
  }

  private circle(op: Extract<PathOp, { op: 'circle' }>): void {
    const env = cloneEnv(this.env)
    applyOpts(env, op.opts, 'path', this.im.notes)
    const [lx, ly] = this.radii(env, op.rx, op.ry)
    const { sx, sy, rot } = this.ortho(env)
    const rx = Math.abs(lx) * sx
    const ry = Math.abs(ly) * sy
    const c = this.cur.p
    const round = Math.abs(rx - ry) < EPS
    // Un círculo pequeño medido en pt es un punto marcado.
    const inPt = /pt\s*$/.test(op.rx ?? env.ext.get('radius') ?? '')
    if (rx < EPS || ry < EPS) throw new ParseFail(tr('Un círculo de radio 0 no se admite.'))
    this.open = null
    if (round && inPt && rx <= 10 * CM_PER_PT) {
      const el = this.styled(makeDot(c))
      el.size = Number((rx / CM_PER_PT).toFixed(3))
      this.shape(el)
      this.labelled = { el, anchor: 'south west' }
      return
    }
    const el = this.styled(makeEllipse(c, rx, round ? rx : ry))
    const turn = normalizeDeg(rot)
    if (!round && turn !== 0 && turn !== 180) el.rotate = turn
    this.shape(el)
  }

  private arc(op: Extract<PathOp, { op: 'arc' }>): void {
    const env = cloneEnv(this.env)
    applyOpts(env, op.opts, 'path', this.im.notes)
    const deg = (v: string | null, key: string): number | null => {
      const s = v ?? env.ext.get(key)
      return s === undefined || s === null ? null : number(s, tr('dirección'))
    }
    let start = deg(op.start, 'start angle')
    let end = deg(op.end, 'end angle')
    const delta = deg(null, 'delta angle')
    if (start === null && end !== null && delta !== null) start = end - delta
    if (end === null && start !== null && delta !== null) end = start + delta
    if (start === null || end === null) throw new ParseFail(tr('A un arco le faltan sus ángulos.'))
    const [rx, ry] = this.radii(env, op.rx, op.ry)
    const from = this.cur
    const inv = invert(this.env.m)
    if (!inv) throw new ParseFail(tr('Esta transformación no se admite.'))
    const a = apply(inv, from.p)
    const t = (d: number): Point => ({ x: Math.cos((d * Math.PI) / 180), y: Math.sin((d * Math.PI) / 180) })
    const c = { x: a.x - rx * t(start).x, y: a.y - ry * t(start).y }
    const at = (d: number): Point => apply(this.env.m, { x: c.x + rx * t(d).x, y: c.y + ry * t(d).y })
    const p = parts(this.env.m)
    let segs: Seg[]
    if (p && Math.abs(rx * p.sx - ry * p.sy) < EPS) {
      const turn = (d: number): number => round6(p.flip ? p.rot - d : p.rot + d)
      const center = apply(this.env.m, c)
      let [s, e] = [turn(start), turn(end)]
      // El mismo arco con ángulos sencillos.
      const k = Math.floor(Math.min(s, e) / 360) * 360
      if (k !== 0 && p.rot !== 0) [s, e] = [s - k, e - k]
      segs = [{ k: 'arc', a: from.p, b: at(end), c: center, r: rx * p.sx, start: s, end: e, labels: [] }]
    } else {
      // Arco de elipse: curvas de Bézier de hasta 90°.
      const n = Math.max(1, Math.ceil(Math.abs(end - start) / 90 - EPS))
      const step = (end - start) / n
      const k = (4 / 3) * Math.tan((step * Math.PI) / 720)
      const vec = (d: number): Point => applyVec(this.env.m, { x: -rx * t(d).y * k, y: ry * t(d).x * k })
      segs = Array.from({ length: n }, (_, i): Seg => {
        const [d0, d1] = [start + i * step, start + (i + 1) * step]
        const [p0, p1, v0, v1] = [at(d0), at(d1), vec(d0), vec(d1)]
        const c1 = { x: p0.x + v0.x, y: p0.y + v0.y }
        const c2 = { x: p1.x - v1.x, y: p1.y - v1.y }
        return { k: 'curve', a: p0, c1, c2, b: p1, labels: [] }
      })
    }
    const to = { p: at(end), named: null }
    this.last = to.p
    this.add({ p: from.p, named: null }, to, segs, [])
  }

  private grid(op: Extract<PathOp, { op: 'grid' }>): void {
    const env = cloneEnv(this.env)
    applyOpts(env, op.opts, 'path', this.im.notes)
    const a = this.cur.p
    const b = this.spot(op.to).p
    const { ext } = env
    const { sx, sy, rot } = this.ortho(env)
    const step = (key: string, u: Point): number => {
      const s = ext.get(key) ?? ext.get('step')
      return s ? length(s, Math.hypot(u.x, u.y)) : 1
    }
    const [gx, gy] = [step('xstep', env.ux) * sx, step('ystep', env.uy) * sy]
    const multiple = (v: number): boolean => Math.abs(v / gx - Math.round(v / gx)) < 1e-4
    if (Math.abs(gx - gy) > EPS || Math.abs(rot) > EPS || !multiple(env.m.e) || !multiple(env.m.f))
      throw new ParseFail(tr('Una rejilla girada, desplazada o con pasos distintos en x e y no se admite.'))
    const el = this.styled(makeGrid(lerp(a, b, 0.5), Math.abs(b.x - a.x), Math.abs(b.y - a.y)))
    el.step = gx
    el.style.fill = null
    if (el.w > EPS && el.h > EPS) this.shape(el)
    this.move({ p: b, named: null })
  }

  // ——— plot ———

  private plots(ops: PlotOp[]): void {
    const { im, env } = this
    if (ops.some((o) => o.joined)) throw new ParseFail(tr('Un «-- plot» unido a otra línea no se admite.'))
    const env2 = ops.map((o) => {
      const e = cloneEnv(env)
      applyOpts(e, o.opts, 'path', im.notes)
      return e
    })
    this.lastSeg = null
    const style = toStyle(env.look)
    const funcs = ops.map((o, i) => plotFunc(o, env2[i]))
    if (funcs.every((f) => f !== null)) {
      // Varios plot de la misma función son una sola, partida por una asíntota: se junta si sale igual.
      const [f, z] = [funcs[0], funcs[funcs.length - 1]]
      const equal = funcs.every((g) => g.exprX === f.exprX && g.exprY === f.exprY && g.mode === f.mode)
      const whole = { ...f, max: z.max }
      const joined = funcs.length > 1 && equal && funcGeom(whole)?.pieces.length === funcs.length
      const list = joined ? [whole] : funcs
      for (const el of list) {
        el.style = { ...style, textColor: '#000000' }
        if (el.style.stroke !== null || el.style.fill !== null) this.shapes.push(el)
      }
      const el = list[list.length - 1]
      this.labelled = { el, anchor: 'west' }
      const g = funcGeom(el)
      const pts = g?.pieces[g.pieces.length - 1]?.pts
      const end = pts?.[pts.length - 1]
      this.cur = { p: end ? { x: el.pos.x + end.x, y: el.pos.y + end.y } : el.pos, named: null }
      return
    }
    for (const [i, o] of ops.entries()) {
      const els = plotPoints(o, env2[i], (c) => this.spot(c, env2[i]).p, im.notes)
      els.forEach((el, k) => {
        el.style = {
          ...style,
          textColor: '#000000',
          arrowStart: k === 0 ? style.arrowStart : 'none',
          arrowEnd: k === els.length - 1 ? style.arrowEnd : 'none'
        }
        if (el.style.stroke !== null || el.style.fill !== null) this.shapes.push(el)
      })
      const z = els[els.length - 1]
      if (els.length > 1 && style.fill !== null) throw new ParseFail(tr('Una curva suave rellena no se admite.'))
      this.cur = {
        p: z.type === 'curve' ? z.to : z.type === 'line' ? z.points[z.points.length - 1] : this.cur.p,
        named: null
      }
    }
  }

  // ——— Final ———

  private finish(): void {
    const { look } = this.env
    const style = toStyle(look)
    const subs = this.subs.filter((s) => s.segs.length > 0)
    const made: Element[] = [...this.shapes]
    subs.forEach((s, i) => {
      // TikZ solo pone puntas en el último trozo del camino.
      const last = i === subs.length - 1 && !s.closed
      const st = {
        ...style,
        textColor: '#000000',
        arrowStart: last ? style.arrowStart : ('none' as const),
        arrowEnd: last ? style.arrowEnd : ('none' as const)
      }
      if (st.stroke !== null || st.fill !== null) made.push(...this.convert(s, st))
    })
    this.im.api.push(...made)
    for (const l of this.pending) this.im.api.push(...this.place(l))
    this.im.api.push(...this.after, ...this.poles)
  }

  /** Pone en `el` la etiqueta del tramo, si la tiene. */
  private take(el: Element, seg: Seg | undefined): void {
    const l = seg?.labels[0]
    if (!l || !('text' in el)) return
    this.setText(el, l.plan)
    this.pending = this.pending.filter((x) => x !== l)
  }

  private convert(s: Sub, style: ReturnType<typeof toStyle>): Element[] {
    const { segs } = s
    const corners = this.env.look.corners > 0 && (segs.length > 1 || s.closed)
    if (s.link && style.fill === null && style.stroke !== null && !(corners && segs.length > 1)) {
      const el = { ...makeConnector(s.link.from, s.link.to), ...s.link, style }
      this.take(el, segs[segs.length - 1])
      return [el]
    }
    if (corners && segs.some((x) => x.k === 'line'))
      throw new ParseFail(tr('Una línea con esquinas redondeadas no se admite.'))

    // Todo rectas: una polilínea o un polígono.
    if (segs.every((x) => x.k === 'line')) {
      const el = makeLine([segs[0].a, ...segs.map((x) => x.b)], s.closed && segs.length > 1)
      el.style = style
      this.take(el, segs[0])
      return [el]
    }
    // Porción de tarta: centro, arco y vuelta al centro.
    const [l, arc] = segs
    if (s.closed && segs.length === 2 && l.k === 'line' && arc.k === 'arc' && same(l.a, arc.c)) {
      const el = { ...makeArc(arc.c, arc.r, arc.start, arc.end), sector: true, style }
      return [el]
    }
    if (style.fill !== null && (segs.length > 1 || s.closed))
      throw new ParseFail(tr('Un relleno con bordes curvos y rectos no se admite.'))

    // Mezcla: una pieza por cada curva y por cada serie de rectas.
    const all: Seg[] = [...segs]
    if (s.closed && !same(segs[0].a, segs[segs.length - 1].b))
      all.push({ k: 'line', a: segs[segs.length - 1].b, b: segs[0].a, labels: [] })
    const out: Element[] = []
    for (let i = 0; i < all.length; i++) {
      const x = all[i]
      let el: Element
      if (x.k === 'line') {
        const pts = [x.a, x.b]
        while (all[i + 1]?.k === 'line') pts.push(all[++i].b)
        el = makeLine(pts)
      } else if (x.k === 'curve') el = { ...makeCurve(x.a, x.b), c1: x.c1, c2: x.c2 }
      else el = makeArc(x.c, x.r, x.start, x.end)
      this.take(el, x)
      el.style = { ...style, textColor: el.style.textColor, arrowStart: 'none', arrowEnd: 'none' }
      out.push(el)
    }
    out[0].style.arrowStart = style.arrowStart
    out[out.length - 1].style.arrowEnd = style.arrowEnd
    return out
  }
}

type PathOpNodes = Extract<PathOp, { op: 'line' }>['nodes']

// ——— Código de las opciones ———

function optSrc(o: Opt): string {
  if (o.value === null) return o.key
  return /^[\w.!\- ]*$/.test(o.value) && o.value !== '' ? `${o.key}=${o.value}` : `${o.key}={${o.value}}`
}

/** Opciones de la figura que hacen falta para `code`: todas, menos los estilos que no usa. */
function usedOpts(trail: Opt[], code: string): Opt[] {
  const skip = /^(baseline|remember picture|overlay|trim .*|every picture.*)$/
  const list = trail.filter((o) => !skip.test(o.key))
  const nameOf = (o: Opt): string | null => /^(.*?)\/\./.exec(o.key)?.[1] ?? null
  const plain = list.filter((o) => nameOf(o) === null).map(optSrc)
  let text = `${code} ${plain.join(' ')}`
  const keep = new Set<Opt>(list.filter((o) => nameOf(o) === null))
  for (let grown = true; grown;) {
    grown = false
    for (const o of list) {
      const name = nameOf(o)
      if (name === null || keep.has(o)) continue
      if (!name.startsWith('every ') && !text.includes(name)) continue
      keep.add(o)
      text += ` ${o.value ?? ''}`
      grown = true
    }
  }
  return list.filter((o) => keep.has(o))
}

// ——— Entrada ———

/** Librerías de TikZ que carga el código, también las que están en comentarios. */
function librariesOf(code: string): string[] {
  const out = new Set<string>()
  for (const m of code.matchAll(/\\usetikzlibrary\s*\{([^}]*)\}/g))
    for (const l of m[1].split(',')) if (l.trim() !== '') out.add(l.trim())
  return [...out]
}

/** Redondea todas las medidas de un elemento, para no arrastrar errores de coma flotante. */
function tidy(v: unknown): void {
  if (typeof v !== 'object' || v === null) return
  for (const [k, x] of Object.entries(v)) {
    if (typeof x === 'number') (v as Record<string, unknown>)[k] = round6(x)
    else tidy(x)
  }
}

/**
 * Los cables rectos o con un codo que van de pata a pata pasan a ser conectores: siguen a los símbolos al moverlos.
 * Menos los que acaban en un terminal hueco, que los taparía (los conectores se exportan al final).
 */
function joinPins(els: Element[]): void {
  const parts = els.filter((e): e is SymbolElement => e.type === 'symbol')
  const holes = els.flatMap((e) => (e.type === 'ellipse' && e.rx < 0.1 ? [e.center] : []))
  const pinAt = (p: Point): { id: Id; pin: string } | null => {
    if (holes.some((h) => same(h, p))) return null
    for (const s of parts) {
      const n = nearestPin(s, p)
      if (n.dist < 1e-3) return { id: s.id, pin: n.pin }
    }
    return null
  }
  const wire = (el: LineElement): ConnectorElement | null => {
    const { points: p, style } = el
    if (el.closed || el.text !== '' || style.fill !== null || el.group || p.length > 3) return null
    const [a, z] = [pinAt(p[0]), pinAt(p[p.length - 1])]
    if (!a || !z || a.id === z.id) return null
    const flat = (i: number): boolean => Math.abs(p[i].y - p[i + 1].y) < 1e-4
    const tall = (i: number): boolean => Math.abs(p[i].x - p[i + 1].x) < 1e-4
    const route = p.length === 2 ? 'straight' : flat(0) && tall(1) ? 'hv' : tall(0) && flat(1) ? 'vh' : null
    if (route === null) return null
    return { ...makeConnector(a.id, z.id), fromPin: a.pin, toPin: z.pin, route, style }
  }
  els.forEach((e, i) => {
    if (e.type === 'line') els[i] = wire(e) ?? e
  })
}

/** Convierte código TikZ en elementos. Nunca lanza por el código: lo que no se entiende queda en `raws`. */
export function importTikz(code: string, opts: ImportOptions = {}): ImportResult {
  const file = parseTikz(code)
  const circuit = usesCircuitikz(code)
  const im = new Importer(opts.measure ?? roughMeasure, opts.taken ?? [], [
    ...librariesOf(code),
    ...(circuit ? ['circuitikz'] : [])
  ])
  const pic = file.pictures[opts.picture ?? 0]
  const env = rootEnv()
  const missing = new Set<string>()
  env.images = (name) => {
    const img = opts.images?.(name) ?? null
    if (!img) missing.add(name)
    return img
  }
  im.ambient(env, packageOpts(code))
  im.run(
    file.preamble.filter((s) => s.kind === 'set' || s.kind === 'color'),
    env
  )
  if (pic) {
    im.ambient(env, pic.opts)
    im.run(pic.body, env)
  }
  if (circuit) joinPins(im.out)
  tidy(im.out)
  return {
    elements: im.out,
    raws: im.raws,
    notes: [...im.notes],
    missing: [...missing],
    pictures: file.pictures.length
  }
}
