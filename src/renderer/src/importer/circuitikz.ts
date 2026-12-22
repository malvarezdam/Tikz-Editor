// circuitikz → símbolos de la biblioteca. Medidas y convenios (lados, sentidos, patas) tomados de circuitikz 1.8.
import type { Element, LabelSide, Point, SymbolElement } from '@/model/types'
import { makeCurve, makeDot, makeEllipse, makeLine, makeSymbol, makeText } from '@/model/defaults'
import { normalizeDeg } from '@/model/props'
import { SYMBOLS } from '@/symbols/library'
import { anchorToward, labelSpot, pinPoint, symbolPoint } from '@/symbols/symbol'
import type { NodeSpec, Opt } from './ast'
import type { Named } from './coords'
import { applyOpts, cloneEnv, toStyle, type Env } from './env'
import { ParseFail } from './lexer'
import { apply, applyVec, IDENTITY, mul, parts, scaleMat, type Mat } from './matrix'
import { newGroup, plainText, shapeMat } from './nodes'
import { tr } from '../../../shared/i18n'

// ——— Componentes de dos terminales: `to[R=$R_1$]` ———

interface Bipole {
  symbol: string
  /** Su valor y su `v=` o `i=` son la etiqueta de una fuente. */
  source?: 'v' | 'i'
  /** Relleno del color del trazo. */
  full?: boolean
  /** Se parece, pero no es igual. */
  rough?: boolean
}

const BIPOLES = new Map<string, Bipole>()
const add = (names: string, symbol: string, rest: Omit<Bipole, 'symbol'> = {}): void => {
  for (const n of names.split(',')) BIPOLES.set(n, { symbol, ...rest })
}
add('american resistor', 'resistencia')
add('european resistor,generic', 'impedancia')
add('pR,potentiometer,american potentiometer', 'potenciometro')
add('vR,variable resistor,variable american resistor', 'resistencia_variable')
add('C,capacitor', 'condensador')
add('vC,variable capacitor', 'condensador_variable')
add('eC,ecapacitor,elko,pC,polar capacitor', 'electrolitico')
add('cC,curved capacitor', 'electrolitico', { rough: true })
add('L,inductor,american inductor,cute inductor', 'bobina')
add('european inductor', 'bobina', { rough: true })
for (const [short, long, symbol] of [
  ['D', 'diode', 'diodo'],
  ['zD', 'Zener diode', 'zener'],
  ['sD', 'Schottky diode', 'schottky'],
  ['leD', 'led', 'led']
]) {
  add(`${short},${short}o,${short}-,${long},empty ${long},stroke ${long}`, symbol)
  add(`${short}*,full ${long}`, symbol, { full: true })
}
add('battery', 'bateria', { source: 'v' })
add('battery1,battery2', 'pila', { source: 'v' })
add('american voltage source,vsourceAM', 'fuente_tension', { source: 'v' })
add('european voltage source,vsourceEU', 'fuente_tension_iec', { source: 'v' })
add('american current source,isourceAM', 'fuente_corriente', { source: 'i' })
add('european current source,isourceEU', 'fuente_corriente_iec', { source: 'i' })
add('sV,vsourcesin,sinusoidal voltage source', 'fuente_alterna', { source: 'v' })
add('sI,isourcesin,sinusoidal current source', 'fuente_alterna', { source: 'i' })
add('cV,cvsource,controlled voltage source,controlled vsource', 'fuente_dependiente', { source: 'v' })
add('american controlled voltage source,cvsourceAM', 'fuente_dependiente', { source: 'v' })
add('cI,cisource,controlled current source,controlled isource', 'corriente_dependiente', { source: 'i' })
add('american controlled current source,cisourceAM', 'corriente_dependiente', { source: 'i' })
add('switch,spst,nos,normal open switch,cute open switch,cosw', 'interruptor')
add('closing switch,cspst,opening switch,ospst', 'interruptor', { rough: true })
add('ncs,normal closed switch,cute closed switch,ccsw', 'interruptor_cerrado')
add('push button,nopb,normally open push button', 'pulsador')
add('fuse,afuse,asymmetric fuse', 'fusible')
add('lamp,bulb', 'bombilla')
add('voltmeter', 'voltimetro')
add('ammeter', 'amperimetro')
add('ohmmeter', 'ohmimetro')
add('spring', 'muelle')
add('damper', 'amortiguador')

/** Componentes cuyo dibujo depende de si el estilo es americano o europeo. */
function bipoleOf(key: string, env: Env): Bipole | null {
  const { v, i, r } = env.circuit
  if (key === 'R' || key === 'resistor') return BIPOLES.get(r ? 'american resistor' : 'european resistor')!
  if (['V', 'vsource', 'voltage source'].includes(key)) return BIPOLES.get(v ? 'vsourceAM' : 'vsourceEU')!
  if (['I', 'isource', 'current source'].includes(key)) return BIPOLES.get(i ? 'isourceAM' : 'isourceEU')!
  return BIPOLES.get(key) ?? null
}

/** Unidades de siunitx más usadas en circuitos. */
const UNITS: Record<string, string> = {
  ...{ giga: 'G', mega: 'M', kilo: 'k', milli: 'm', micro: '\\mu ', nano: 'n', pico: 'p', centi: 'c' },
  ...{ ohm: '\\Omega ', volt: 'V', ampere: 'A', farad: 'F', henry: 'H', watt: 'W', hertz: 'Hz', second: 's' },
  ...{ metre: 'm', meter: 'm', coulomb: 'C', siemens: 'S', kelvin: 'K', degree: '^\\circ ', per: '/' }
}

function unitTex(src: string): string {
  const out = src.replace(/\\([A-Za-z]+)\s*/g, (_, u: string) => {
    if (!Object.hasOwn(UNITS, u)) throw new ParseFail(tr('La unidad \\{0} no se admite.', u))
    const t = UNITS[u]
    return /^[A-Za-z]+$/.test(t) ? `\\mathrm{${t}}` : t
  })
  return out.trim()
}

/** Etiqueta de circuitikz → texto: `5<\kilo\ohm>` y `\SI{5}{\kilo\ohm}` pasan a fórmula. */
function labelText(src: string): string {
  const bare = (s: string): string => s.trim().replace(/^\$(.*)\$$/s, '$1')
  const m = /^([^<]*)<([^<>]*\\[^<>]*)>$/s.exec(src.trim())
  if (m) return `$${bare(m[1])}${m[1].trim() === '' ? '' : '\\,'}${unitTex(m[2])}$`
  const si = src
    .replace(/\\(?:SI|qty)\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, n: string, u: string) => `$${n}\\,${unitTex(u)}$`)
    .replace(/\\(?:si|unit)\s*\{([^{}]*)\}/g, (_, u: string) => `$${unitTex(u)}$`)
  return plainText(si)
}

type Pole = 'circ' | 'ocirc'
const POLES: Record<string, Pole | null> = { '': null, '*': 'circ', o: 'ocirc', '.': null }

/** `v^<`, `i>_`: lado de la etiqueta, sentido y, en las corrientes, si va antes del componente. */
interface Mark {
  text: string
  up: boolean
  back: boolean
  before: boolean
}

interface Request {
  /** null = `short` u `open`. */
  part: Bipole | null
  open: boolean
  style: Opt[]
  label: Mark | null
  note: Mark | null
  v: Mark | null
  i: Mark | null
  poles: [Pole | null, Pole | null]
  mirror: boolean
  invert: boolean
  name: string | null
}

/** Lee las opciones de un `to[…]`; null si no lleva ningún componente de circuitikz. */
function readBipole(opts: Opt[], env: Env, notes: Set<string>): Request | null {
  const kind = opts.filter((o) => o.key === 'short' || o.key === 'open' || sourceKey(o.key, env) !== null)
  if (kind.length === 0) return null
  if (kind.length > 1) throw new ParseFail(tr('Hay más de un componente en el mismo tramo.'))
  const req: Request = {
    ...{ part: null, open: false, style: [], label: null, note: null, v: null, i: null },
    ...{ poles: [null, null], mirror: false, invert: false, name: null }
  }
  const mark = (value: string, signs: string, up: boolean): Mark => ({
    text: labelText(value),
    up: /[\^_]/.test(signs) ? signs.includes('^') : up,
    back: signs.includes('<'),
    // `i>^` y `i<` van antes del componente; `i^>` e `i`, después.
    before: signs === '<' || /^[<>][\^_]/.test(signs)
  })
  for (const o of opts) {
    const { key } = o
    const value = o.value ?? ''
    if (o === kind[0]) {
      const src = sourceKey(key, env)
      req.open = key === 'open'
      if (!src) continue
      req.part = src.part
      if (src.part.rough) notes.add(tr('dibujo exacto de «{0}»', key))
      if (value === '') continue
      const m = mark(value, src.signs, true)
      if (src.part.source === 'v') req.v = m
      else if (src.part.source === 'i') req.i = m
      else req.label = m
      continue
    }
    const pole = /^([*o.]?)-([*o.]?)$/.exec(key)
    const sided = /^(l|label|a|annotation|v|i)([\^_<>]*)$/.exec(key)
    if (pole && o.value === null) req.poles = [POLES[pole[1]], POLES[pole[2]]]
    else if (sided && o.value !== null) {
      const what = sided[1][0] as 'l' | 'a' | 'v' | 'i'
      const source = req.part?.source ?? sourceKey(kind[0].key, env)?.part.source
      const m = mark(value, sided[2], what === 'l' || what === 'i' || (what === 'v' && source === 'v'))
      if (what === 'l') req.label = m
      else if (what === 'a') req.note = { ...m, up: /[\^_]/.test(sided[2]) ? m.up : false }
      else req[what] = m
    } else if (key === 'mirror') req.mirror = value !== 'false'
    else if (key === 'invert' || key === 'reversed') req.invert = value !== 'false'
    else if (key === 'n' || key === 'name') req.name = value
    else req.style.push(o)
  }
  // `a` sin lado va enfrente de la etiqueta.
  if (req.note && req.label && !opts.some((o) => /^(a|annotation)[\^_]/.test(o.key))) req.note.up = !req.label.up
  return req
}

function sourceKey(key: string, env: Env): { part: Bipole; signs: string } | null {
  const whole = bipoleOf(key, env)
  if (whole) return { part: whole, signs: '' }
  const m = /^(.*?)([\^_<>]+)$/.exec(key)
  const part = m && bipoleOf(m[1], env)
  return part?.source ? { part, signs: m![2] } : null
}

export interface Placed {
  /** Símbolos y anotaciones, en orden. */
  els: Element[]
  /** Puntos de unión: van encima de los cables. */
  poles: Element[]
  /** Tramos de cable, de extremo a extremo. */
  wires: [Point, Point][]
  part: { el: SymbolElement; name: string | null; named: Named } | null
  open: boolean
}

/** Largo normal de un componente (cm); en un tramo más corto se encoge. */
const LENGTH = 2

export function placeBipole(opts: Opt[], outer: Env, a: Point, b: Point, notes: Set<string>): Placed | null {
  const req = readBipole(expand(opts, outer), outer, notes)
  if (!req) return null
  const env = cloneEnv(outer)
  Object.assign(env.look, { fillOn: false, start: 'none', end: 'none', drawOn: true })
  applyOpts(env, req.style, 'path', notes)
  const style = { ...toStyle(env.look), arrowStart: 'none' as const, arrowEnd: 'none' as const }
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  if (d < 0.05) throw new ParseFail(tr('Un componente necesita dos puntos distintos.'))
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  /** Del marco del componente (x en el sentido del recorrido, centro 0) al dibujo. */
  const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d]
  const vec = (x: number, y: number): Point => ({ x: x * ux - y * uy, y: x * uy + y * ux })
  const at = (x: number, y: number): Point => ({ x: mid.x + vec(x, y).x, y: mid.y + vec(x, y).y })
  const text = (p: Point, s: string, dir: Point): Element => ({
    ...makeText(p, s),
    anchor: anchorToward(dir.x, dir.y).anchor,
    fontSize: env.look.font,
    style: { ...makeText(p, s).style, opacity: style.opacity, textColor: style.textColor }
  })
  const line = (from: Point, to: Point): Element => ({
    ...makeLine([from, to]),
    style: { ...style, dash: 'solid', arrowEnd: 'latex' }
  })

  const out: Placed = { els: [], poles: [], wires: [], part: null, open: req.open }
  const k = Math.min(1, d / LENGTH)
  let body = 0
  let high = 0.1
  if (req.part) {
    const s = SYMBOLS.get(req.part.symbol)!
    const el = makeSymbol(mid, req.part.symbol)
    Object.assign(el, { w: s.w * k, h: s.h * k, flip: req.mirror !== req.invert, fontSize: env.look.font })
    const rot = normalizeDeg(deg + (req.mirror ? 180 : 0))
    if (rot !== 0) el.rotate = rot
    el.style = { ...style, fill: req.part.full ? style.stroke : null }
    body = 0.5 * k
    high = el.h / 2
    const half = (s.w / 2) * k
    if (d > 2 * half + 1e-6) out.wires.push([a, at(-half, 0)], [at(half, 0), b])
    // La etiqueta cabe en el símbolo; en una fuente, lo es su tensión.
    const own = req.label ?? (req.part.source === 'v' && american(req, env) ? req.v : null)
    if (own && own.text !== '') {
      el.text = own.text
      el.side = sideToward(el, vec(0, own.up ? 1 : -1))
    }
    out.els.push(el)
    out.part = { el, name: req.name, named: named(el, { left: 'a', right: 'b', wiper: 'c' }, mid) }
  } else if (!req.open) out.wires.push([a, b])

  const group = (els: Element[]): void => {
    const g = newGroup()
    out.els.push(...(els.length > 1 ? els.map((e) => ({ ...e, group: g })) : els))
  }
  if (!req.part && req.label && req.label.text !== '') {
    const y = req.label.up ? 1 : -1
    out.els.push(text(at(0, 0), req.label.text, vec(0, y)))
  }
  if (req.note && req.note.text !== '') {
    const y = req.note.up ? 1 : -1
    out.els.push(text(at(0, y * high), req.note.text, vec(0, y)))
  }
  if (req.v && !(req.part?.source === 'v' && american(req, env) && !req.label))
    group(voltage(req, env, { d, body, high, at, vec, text, line, curve: style }))
  if (req.i) {
    const x = req.part ? (body + d / 2) / 2 : 0
    const c = req.i.before ? -x : x
    const [from, to] = req.i.back ? [c + 0.1, c - 0.08] : [c - 0.1, c + 0.08]
    const y = req.i.up ? 1 : -1
    group([line(at(from, 0), at(to, 0)), ...(req.i.text === '' ? [] : [text(at(c, 0.05 * y), req.i.text, vec(0, y))])])
  }
  req.poles.forEach((p, n) => p && out.poles.push(pole(p, n === 0 ? a : b, style.stroke ?? '#000000')))
  return out
}

/** ¿La tensión de una fuente es solo su etiqueta? Sí en el estilo americano: el signo ya está dibujado. */
function american(req: Request, env: Env): boolean {
  return env.circuit.v && !!req.part && req.part.symbol !== 'fuente_alterna' && req.v?.back !== true
}

interface Frame {
  d: number
  body: number
  high: number
  at: (x: number, y: number) => Point
  vec: (x: number, y: number) => Point
  text: (p: Point, s: string, dir: Point) => Element
  line: (from: Point, to: Point) => Element
  curve: Element['style']
}

/** Tensión entre los extremos: signos + y − (americano) o una flecha (europeo). */
function voltage(req: Request, env: Env, f: Frame): Element[] {
  const v = req.v!
  const y = v.up ? 1 : -1
  const dir = v.back ? -1 : 1
  const label = (p: Point): Element[] => (v.text === '' ? [] : [f.text(p, v.text, f.vec(0, y))])
  if (env.circuit.v) {
    const over = req.part?.source === 'v'
    const x = over ? 0.33 : req.part ? (f.body + f.d / 2) / 2 : f.d * 0.35
    const h = over ? f.high + 0.1 : req.part ? 0.24 : 0
    const signs = [
      f.text(f.at(-x * dir, h * y), '$+$', { x: 0, y: 0 }),
      f.text(f.at(x * dir, h * y), '$-$', { x: 0, y: 0 })
    ]
    if (req.part) return [...signs, ...label(f.at(0, (over ? f.high + 0.05 : Math.max(f.high, 0.25)) * y))]
    return [...signs, ...(v.text === '' ? [] : [f.text(f.at(0, 0), v.text, { x: 0, y: 0 })])]
  }
  if (req.part?.source === 'v') {
    const h = (f.high + 0.06) * y
    return [f.line(f.at(-0.3 * dir, h), f.at(0.3 * dir, h)), ...label(f.at(0, h))]
  }
  const x = req.part ? (f.body + f.d / 2) / 2 : f.d * 0.35
  const deep = req.part ? Math.max(0.37, f.high + 0.03) : 0.35
  const near = req.part ? 0.12 : 0
  const [from, to] = [f.at(-x * dir, near * y), f.at(x * dir, near * y)]
  const bow = ((deep - near / 4) / 0.75) * y
  const arrow = {
    ...makeCurve(from, to),
    c1: f.at(-x * 0.35 * dir, bow),
    c2: f.at(x * 0.35 * dir, bow),
    style: { ...f.curve, dash: 'solid' as const, arrowEnd: 'latex' as const }
  }
  return [arrow, ...label(f.at(0, deep * y))]
}

function pole(kind: Pole, p: Point, color: string): Element {
  if (kind === 'circ') {
    const el = makeDot(p)
    el.style.fill = color
    return el
  }
  const el = makeEllipse(p, 0.06, 0.06)
  el.style = { ...el.style, stroke: color, fill: '#ffffff' }
  return el
}

/** Lado del símbolo que, ya girado, queda más cerca de la dirección `v`. */
function sideToward(el: SymbolElement, v: Point): LabelSide {
  const score = (side: LabelSide): number => {
    const p = labelSpot({ ...el, side }).at
    const [x, y] = [p.x - el.center.x, p.y - el.center.y]
    return (x * v.x + y * v.y) / Math.hypot(x, y)
  }
  return (['n', 's', 'e', 'w'] as const).reduce((a, b) => (score(b) > score(a) + 1e-9 ? b : a))
}

/** Estilos del usuario con nombre: circuitikz los usa para agrupar opciones. */
function expand(opts: Opt[], env: Env): Opt[] {
  return opts.filter((o) => !(o.value === null && env.styles.has(o.key) && env.styles.get(o.key) === ''))
}

// ——— Componentes de tipo nodo: `node[npn] (Q1) {}` ———

interface Part {
  symbol: string
  /** Centro del símbolo contado desde el centro del nodo, y su escala; `sy` negativa = cabeza abajo. */
  at: [number, number]
  sx: number
  sy: number
  /** Ancla de circuitikz → terminal del símbolo. */
  pins: Record<string, string>
  /** Dónde va su texto. */
  side: LabelSide
}

const GATE = { at: [-0.616, 0] as [number, number], sx: 0.77, sy: 1.12, side: 'c' as const }
const ONE_IN = {
  at: [0, 0] as [number, number],
  sx: 0.7,
  sy: 1,
  side: 'c' as const,
  pins: { in: 'a', 'in 1': 'a', out: 'out' }
}
const BJT = { at: [-0.42, 0] as [number, number], sx: 0.84, side: 'e' as const }
const FET = { at: [-0.49, 0] as [number, number], sx: 0.98, side: 'e' as const }
const FLIPFLOP = { at: [0, 0] as [number, number], sx: 1.12, sy: 1.68, side: 'c' as const }
const TOP = 0.77 / 0.75
const gate = (symbol: string): Part => ({ ...GATE, symbol, pins: { 'in 1': 'a', 'in 2': 'b', out: 'out' } })
const bjt = { B: 'b', base: 'b', C: 'c', collector: 'c', E: 'e', emitter: 'e' }
const fet = { G: 'g', gate: 'g', D: 'd', drain: 'd', S: 's', source: 's' }

const PARTS: Record<string, Part> = {
  npn: { ...BJT, symbol: 'npn', sy: TOP, pins: bjt },
  pnp: { ...BJT, symbol: 'pnp', sy: -TOP, pins: bjt },
  nmos: { ...FET, symbol: 'nmos', sy: TOP, pins: fet },
  pmos: { ...FET, symbol: 'pmos', sy: -TOP, pins: fet },
  'op amp': {
    symbol: 'operacional',
    at: [0, 0],
    sx: 1.19,
    sy: 0.98,
    pins: { '+': 'mas', '-': 'menos', out: 'out' },
    side: 'c'
  },
  'and port': gate('and'),
  'or port': gate('or'),
  'nand port': gate('nand'),
  'nor port': gate('nor'),
  'xor port': gate('xor'),
  'xnor port': gate('xnor'),
  'not port': { ...ONE_IN, symbol: 'not' },
  'buffer port': { ...ONE_IN, symbol: 'buffer' },
  ground: { symbol: 'tierra', at: [0, -0.375], sx: 0.6, sy: 0.75, pins: {}, side: 's' },
  vcc: { symbol: 'alimentacion', at: [0, 0.21], sx: 0.84, sy: 0.84, pins: {}, side: 'n' },
  vee: { symbol: 'alimentacion', at: [0, -0.21], sx: 0.84, sy: -0.84, pins: {}, side: 's' },
  spdt: {
    symbol: 'conmutador',
    at: [0, 0],
    sx: 0.595,
    sy: 1.26,
    pins: { in: 'a', 'out 1': 'b', 'out 2': 'c' },
    side: 'n'
  },
  'transformer core': {
    symbol: 'transformador',
    at: [0, 0],
    sx: 1.05,
    sy: 2.1,
    pins: { A1: 'a', A2: 'b', B1: 'c', B2: 'd' },
    side: 'n'
  },
  'flipflop D': {
    ...FLIPFLOP,
    symbol: 'biestable_d',
    pins: { 'pin 1': 'd', 'pin 3': 'clk', 'pin 6': 'q', 'pin 4': 'qn' }
  },
  'flipflop JK': {
    ...FLIPFLOP,
    symbol: 'biestable_jk',
    pins: { 'pin 1': 'j', 'pin 2': 'clk', 'pin 3': 'k', 'pin 6': 'q', 'pin 4': 'qn' }
  },
  'flipflop SR': {
    ...FLIPFLOP,
    symbol: 'biestable_sr',
    pins: { 'pin 1': 's', 'pin 3': 'r', 'pin 6': 'q', 'pin 4': 'qn' }
  }
}
/** Nombre en el código → el de la tabla. Con `~`, solo se parece. */
const ALIASES: Record<string, string> = {
  ...{ vdd: 'vcc', vss: 'vee', tlground: '~ground', rground: '~ground', sground: '~ground', cground: '~ground' },
  ...{ eground: '~ground', pground: '~ground', nground: '~ground', transformer: '~transformer core' }
}

function partKey(key: string): string | null {
  const k = key.replace(/^american (?=\w+ port$)/, '')
  const to = ALIASES[k] ?? k
  return Object.hasOwn(PARTS, to.replace('~', '')) || to === 'circ' || to === 'ocirc' ? to : null
}

/** ¿Es `node[…]` un componente de circuitikz? */
export function isPart(opts: Opt[]): boolean {
  return opts.some((o) => o.value === null && partKey(o.key) !== null)
}

export interface PlacedPart {
  els: Element[]
  el: SymbolElement | null
  named: Named
}

export function placePart(spec: NodeSpec, outer: Env, at: Point, notes: Set<string>): PlacedPart {
  const own = spec.opts.find((o) => o.value === null && partKey(o.key) !== null)!
  let key = partKey(own.key)!
  if (key.startsWith('~')) {
    key = key.slice(1)
    notes.add(tr('dibujo exacto de «{0}»', own.key))
  }
  const env = cloneEnv(outer)
  Object.assign(env.look, { drawOn: true, fillOn: false, start: 'none', end: 'none' })
  for (const k of [...env.ext.keys()]) if (k !== 'transform shape') env.ext.delete(k)
  env.m = IDENTITY
  let upside = false
  let three = false
  const rest = spec.opts.filter((o) => {
    if (o === own) return false
    if (o.key === 'noinv input up') upside = true
    else if (o.key === 'number inputs') {
      three = o.value === '3'
      if (!three && o.value !== '2') throw new ParseFail(tr('Solo se admiten puertas de 2 o 3 entradas.'))
    } else return !['noinv input down', 'nobase', 'nocircle'].includes(o.key)
    return false
  })
  applyOpts(env, rest, 'node', notes)
  if (env.ext.has('place')) throw new ParseFail(tr('Colocar un componente respecto a otro (of) no se admite.'))
  const m = mul(shapeMat(outer, env.ext), env.m)
  const anchor = env.ext.get('anchor') ?? 'center'
  const style = { ...toStyle(env.look), arrowStart: 'none' as const, arrowEnd: 'none' as const }
  const text = labelText(spec.text ?? '')

  if (key === 'circ' || key === 'ocirc') {
    const p = { x: at.x + m.e, y: at.y + m.f }
    const els = [pole(key, p, style.stroke ?? '#000000')]
    if (text !== '') {
      const t = makeText(p, text)
      Object.assign(t, { anchor: 'south west', fontSize: env.look.font })
      t.style.textColor = style.textColor
      els.push(t)
    }
    return {
      els,
      el: null,
      named: { shape: { kind: 'rect', center: p, hw: 0.05, hh: 0.05 }, id: null, raw: false, node: false }
    }
  }

  let part = PARTS[key]
  if (three) {
    if (key !== 'and port' && key !== 'or port') throw new ParseFail(tr('Esta puerta con 3 entradas no se admite.'))
    part = { ...part, symbol: `${part.symbol}3`, pins: { 'in 1': 'a', 'in 2': 'b', 'in 3': 'c', out: 'out' } }
  }
  if (upside) {
    if (key !== 'op amp') throw new ParseFail(tr('La opción «noinv input up» no se admite aquí.'))
    part = { ...part, sy: -part.sy }
  }
  const s = SYMBOLS.get(part.symbol)!
  const base: Mat = { ...m, e: at.x + m.e, f: at.y + m.f }
  const p = parts(mul(m, scaleMat(part.sx, part.sy)))
  if (!p) throw new ParseFail(tr('Un componente inclinado no se admite.'))
  const el = makeSymbol(apply(base, { x: part.at[0], y: part.at[1] }), part.symbol)
  Object.assign(el, { w: s.w * p.sx, h: s.h * p.sy, flip: p.flip, fontSize: env.look.font, style })
  // Reflejado, el eje x apunta al revés: el giro se mide en el eje y.
  const t = mul(m, scaleMat(part.sx, part.sy))
  const rot = normalizeDeg((Math.atan2(-t.c, t.d) * 180) / Math.PI)
  if (rot !== 0) el.rotate = rot
  const node = named(el, part.pins, { x: base.e, y: base.f })
  if (anchor !== 'center' && anchor !== 'text') {
    const q = node.anchors!.get(anchor)
    if (!q) throw new ParseFail(tr('El ancla «{0}» no se admite.', anchor))
    const [dx, dy] = [base.e - q.x, base.f - q.y]
    el.center = { x: el.center.x + dx, y: el.center.y + dy }
    return finish(named(el, part.pins, { x: base.e + dx, y: base.f + dy }))
  }
  return finish(node)

  function finish(n: Named): PlacedPart {
    if (text !== '') {
      el.text = text
      const dirs: Record<LabelSide, Point> = {
        ...{ n: { x: 0, y: 1 }, s: { x: 0, y: -1 }, e: { x: 1, y: 0 }, w: { x: -1, y: 0 }, c: { x: 0, y: 0 } }
      }
      el.side = part.side === 'c' ? 'c' : sideToward(el, applyVec(m, dirs[part.side]))
    }
    return { els: [el], el, named: n }
  }
}

/** Nombre de un componente, con sus patas y las anclas de su caja. */
function named(el: SymbolElement, pins: Record<string, string>, center: Point): Named {
  const s = SYMBOLS.get(el.symbol)!
  const anchors = new Map<string, Point>([
    ['center', center],
    ['text', center]
  ])
  // Puntos cardinales tal como se ven en el símbolo sin reflejar por la escala.
  for (const [names, x, y] of [
    ['north,n', 0, 1],
    ['south,s', 0, -1],
    ['east,e', 1, 0],
    ['west,w', -1, 0],
    ['north east,ne', 1, 1],
    ['north west,nw', -1, 1],
    ['south east,se', 1, -1],
    ['south west,sw', -1, -1]
  ] as const)
    for (const n of names.split(','))
      anchors.set(n, symbolPoint({ ...el, flip: false, rotate: el.rotate }, { x: (x * s.w) / 2, y: (y * s.h) / 2 }))
  for (const [theirs, ours] of Object.entries(pins)) if (ours in s.pins) anchors.set(theirs, pinPoint(el, ours))
  const shape = { kind: 'rect' as const, center, hw: 0, hh: 0 }
  return { shape, id: null, raw: false, node: false, anchors }
}

/** Opciones de estilo que lleva el propio paquete: `\usepackage[american, siunitx]{circuitikz}`. */
export function packageOpts(code: string): Opt[] {
  const m = /\\usepackage\s*\[([^\]]*)\]\s*\{circuitikz\}/.exec(code)
  return (m?.[1] ?? '')
    .split(',')
    .map((k) => k.trim().replace(/^(american|european)(?=[a-z])/, '$1 '))
    .filter((k) => /^(american|european)( (voltages|currents|resistors))?$/.test(k))
    .map((key) => ({ key, value: null }))
}

export function usesCircuitikz(code: string): boolean {
  // En un trozo suelto no está el paquete: lo delatan los componentes.
  return /\{circuitikz\}|\\ctikzset|\bto\s*\[\s*(short|open|battery\d?|[RLCDVI])\s*[\],=^_*]/.test(code)
}
