// Opciones de TikZ → aspecto (Look), transformación y demás ajustes. Los estilos con nombre se desarrollan aquí.
import type { ArrowTip, Dash, FontSize, Point, Style } from '@/model/types'
import { FONT_PT } from '@/model/defaults'
import { LINE_WIDTHS } from '@/model/palette'
import type { Opt } from './ast'
import { parseColor } from './colors'
import type { ImageLookup } from './images'
import { ParseFail } from './lexer'
import { IDENTITY, mul, rotateMat, scaleMat, shiftMat, type Mat } from './matrix'
import { parseOpts } from './optparse'
import { pgfValue } from './pgfmath'
import { tr } from '../../../shared/i18n'

/** cm por pt de TeX (el mismo valor que usa el lienzo). */
export const CM_PER_PT = 1 / 28.4528

/** '>' = la punta que diga la opción `>=`. */
type Tip = ArrowTip | '>'

export interface Look {
  /** Color general; `stroke`, `fill` y `text` lo sustituyen si no son undefined. */
  color: string
  stroke?: string
  fill?: string
  text?: string
  drawOn: boolean
  fillOn: boolean
  /** pt */
  lineWidth: number
  dash: Dash
  opacity: number
  drawOpacity: number
  fillOpacity: number
  start: Tip
  end: Tip
  tip: ArrowTip
  font: FontSize
  /** Radio de `rounded corners`, en cm. */
  corners: number
}

export interface Env {
  look: Look
  m: Mat
  /** Vectores de `x=` e `y=`, en cm. */
  ux: Point
  uy: Point
  styles: Map<string, string>
  /** Código de cada `\pic` definido. */
  pics: Map<string, string>
  colors: Map<string, string>
  /** Opciones que interpreta quien dibuja: tamaños, posición, dominio… */
  ext: Map<string, string | null>
  /** Imágenes que se tienen, por el nombre que usa el código. */
  images: ImageLookup
  /** Opciones escritas hasta aquí (figura, \tikzset y scopes), para los bloques sin convertir. */
  trail: Opt[]
  /** Estilo americano (true) o europeo de circuitikz en tensiones, corrientes y resistencias. */
  circuit: { v: boolean; i: boolean; r: boolean }
}

export function rootEnv(): Env {
  return {
    look: {
      color: '#000000',
      drawOn: false,
      fillOn: false,
      lineWidth: 0.4,
      dash: 'solid',
      opacity: 1,
      drawOpacity: 1,
      fillOpacity: 1,
      start: 'none',
      end: 'none',
      tip: 'to',
      font: 'normalsize',
      corners: 0
    },
    m: IDENTITY,
    ux: { x: 1, y: 0 },
    uy: { x: 0, y: 1 },
    styles: new Map([
      ['help lines', 'line width=0.2pt, black!50'],
      ['state', 'draw, circle, minimum size=2.5em, every state/.try'],
      ['every state', '']
    ]),
    pics: new Map(),
    colors: new Map(),
    ext: new Map(),
    images: () => null,
    trail: [],
    // Lo que hace circuitikz sin opciones.
    circuit: { v: false, i: false, r: true }
  }
}

export function cloneEnv(e: Env): Env {
  return {
    ...e,
    look: { ...e.look },
    styles: new Map(e.styles),
    pics: new Map(e.pics),
    colors: new Map(e.colors),
    ext: new Map(e.ext)
  }
}

/** Direcciones de `above`, `below left`…: ancla del nodo y sentido. */
export const DIRS: Record<string, { anchor: string; x: number; y: number }> = {
  above: { anchor: 'south', x: 0, y: 1 },
  below: { anchor: 'north', x: 0, y: -1 },
  left: { anchor: 'east', x: -1, y: 0 },
  right: { anchor: 'west', x: 1, y: 0 },
  'above left': { anchor: 'south east', x: -1, y: 1 },
  'above right': { anchor: 'south west', x: 1, y: 1 },
  'below left': { anchor: 'north east', x: -1, y: -1 },
  'below right': { anchor: 'north west', x: 1, y: -1 }
}

const DASHES: Record<string, Dash> = {
  solid: 'solid',
  dashed: 'dashed',
  dotted: 'dotted',
  'dash dot': 'dashdot',
  dashdotted: 'dashdot'
}
const TIPS: Record<string, Tip> = {
  '>': '>',
  '<': '>',
  '|': 'bar',
  Bar: 'bar',
  to: 'to',
  To: 'to',
  'Computer Modern Rightarrow': 'to',
  stealth: 'stealth',
  "stealth'": 'stealth',
  Stealth: 'stealth',
  latex: 'latex',
  "latex'": 'latex',
  Latex: 'latex',
  Triangle: 'latex',
  'triangle 45': 'latex',
  'triangle 60': 'latex',
  Circle: 'circle',
  '*': 'circle'
}
/** Puntas que solo se parecen a la que se pone. */
const ROUGH_TIPS = new Set(['Triangle', 'triangle 45', 'triangle 60'])

/** Se guardan en `ext` sin interpretar. */
const EXTRAS = new Set(
  (
    'minimum width,minimum height,minimum size,inner sep,inner xsep,inner ysep,text width,align,anchor,pos,sloped,' +
    'auto,swap,label,node distance,on grid,domain,samples,variable,smooth,step,xstep,ystep,tension,radius,x radius,' +
    'y radius,start angle,end angle,delta angle,bend left,bend right,in,out,looseness,transform shape'
  ).split(',')
)
/** No cambian lo que se ve, o tan poco que no merece un aviso. */
const SILENT = new Set(
  (
    'name path,name,line cap,line join,cap,join,miter limit,baseline,remember picture,overlay,outer sep,outer xsep,' +
    'outer ysep,text centered,use as bounding box,rectangle,trim left,trim right,bend angle,text height,text depth,' +
    'every node,every path,nodes,local bounding box,draw opacity,font'
  ).split(',')
)
/** Se nota algo, pero la figura sigue siendo la misma: se quitan y se avisa. */
const DROPPED = new Set(
  (
    'shorten >,shorten <,text opacity,thick arrows,dash pattern,dash phase,behind path,on background layer,shading,' +
    'drop shadow,blur shadow,circular drop shadow,rounded rectangle,sharp corners,text justified,text ragged'
  ).split(',')
)
const POSITIONS: Record<string, string> = {
  midway: '0.5',
  'near start': '0.25',
  'near end': '0.75',
  'very near start': '0.125',
  'very near end': '0.875',
  'at start': '0',
  'at end': '1'
}

/** Longitud en cm. Sin unidad vale `perUnit` cm. */
export function length(src: string | null | undefined, perUnit: number, what = tr('medida')): number {
  const v = src === null || src === undefined ? null : pgfValue(src)
  if (!v) throw new ParseFail(tr('No se entiende la {0} «{1}».', what, src ?? ''))
  return v.unit ? v.v : v.v * perUnit
}

export function number(src: string | null | undefined, what = tr('opción')): number {
  const v = src === null || src === undefined ? null : pgfValue(src)
  if (!v) throw new ParseFail(tr('No se entiende la {0} «{1}».', what, src ?? ''))
  return v.v
}

/** Punto `(x,y)` de una opción como `shift={(1,2)}`, en cm antes de la transformación. */
export function optPoint(env: Env, src: string): Point {
  const m = /^\(([^,]+),(.+)\)$/s.exec(src.trim())
  const polar = m ? null : /^\(([^:]+):(.+)\)$/s.exec(src.trim())
  if (m) return userPoint(env, m[1], m[2])
  if (polar) return polarPoint(env, polar[1], polar[2])
  throw new ParseFail(tr('No se entiende el punto «{0}».', src))
}

/** Coordenada cartesiana: los números sin unidad van en los vectores `x` e `y`. */
export function userPoint(env: Env, xs: string, ys: string): Point {
  const x = pgfValue(xs.replace(/^\{|\}$/g, ''))
  const y = pgfValue(ys.replace(/^\{|\}$/g, ''))
  if (!x || !y) throw new ParseFail(tr('No se entiende la coordenada ({0},{1}).', xs, ys))
  const px = x.unit ? { x: x.v, y: 0 } : { x: x.v * env.ux.x, y: x.v * env.ux.y }
  const py = y.unit ? { x: 0, y: y.v } : { x: y.v * env.uy.x, y: y.v * env.uy.y }
  return { x: px.x + py.x, y: px.y + py.y }
}

export function polarPoint(env: Env, angle: string, radius: string): Point {
  const t = (number(angle, tr('dirección')) * Math.PI) / 180
  const r = pgfValue(radius)
  if (!r) throw new ParseFail(tr('No se entiende el radio «{0}».', radius))
  const [c, s] = [r.v * Math.cos(t), r.v * Math.sin(t)]
  if (r.unit) return { x: c, y: s }
  return { x: c * env.ux.x + s * env.uy.x, y: c * env.ux.y + s * env.uy.y }
}

function tipOf(src: string, notes: Set<string>): Tip {
  let s = src.trim()
  if (s.startsWith('{') && s.endsWith('}')) s = s.slice(1, -1).trim()
  if (s === '') return 'none'
  const name = s.replace(/\s*\[.*\]\s*$/s, '')
  if (!Object.hasOwn(TIPS, name)) throw new ParseFail(tr('La punta de flecha «{0}» no se admite.', s))
  if (name !== s || ROUGH_TIPS.has(name)) notes.add(tr('punta de flecha «{0}»', s))
  return TIPS[name]
}

/** Opción de flecha: `->`, `-{Stealth}`, `latex-latex`. null si no lo es. */
function arrow(key: string, notes: Set<string>): [Tip, Tip] | null {
  const m = /^(\{[^]*\}|[<|*>]|[A-Za-z']+)?-(\{[^]*\}|[<|*>]|[A-Za-z']+)?$/.exec(key)
  if (!m || (m[1] && !m[1].startsWith('{') && !(m[1] in TIPS)) || (m[2] && !m[2].startsWith('{') && !(m[2] in TIPS)))
    return null
  return [tipOf(m[1] ?? '', notes), tipOf(m[2] ?? '', notes)]
}

export type Mode = 'ambient' | 'path' | 'node'

/**
 * Aplica opciones a `env` (la cambia). Lo que no se conoce: en un scope o en la figura se avisa en `notes`; en una
 * orden lanza ParseFail, y la orden entera queda sin convertir para no perder nada.
 */
export function applyOpts(env: Env, opts: Opt[], mode: Mode, notes: Set<string>, depth = 0): void {
  if (depth > 20) throw new ParseFail(tr('Hay un estilo que se llama a sí mismo.'))
  for (const o of opts) {
    try {
      applyOpt(env, o, mode, notes, depth)
    } catch (e) {
      if (mode !== 'ambient' || !(e instanceof ParseFail)) throw e
      notes.add(o.value === null ? o.key : `${o.key}=${o.value}`)
    }
  }
}

function applyOpt(env: Env, { key, value }: Opt, mode: Mode, notes: Set<string>, depth: number): void {
  const { look, ext } = env
  const color = (spec: string): string => {
    const c = parseColor(spec, env.colors)
    if (c === null) throw new ParseFail(tr('El color «{0}» no se conoce.', spec))
    return c
  }
  const move = (t: Mat): void => {
    env.m = mul(env.m, t)
  }

  // Definición de un `\pic`: solo se guarda. El bloque sin convertir que la use la lleva consigo.
  if (key.endsWith('/.pic')) {
    env.pics.set(key.slice(0, -5), value ?? '')
    return
  }
  // Definiciones de estilos.
  const def = /^(.*)\/\.(style|append style|prefix style|try|style args|style 2 args|default|code|initial)$/.exec(key)
  if (def) {
    const name = def[1].replace(/^\/tikz\//, '')
    const old = env.styles.get(name)
    if (def[2] === 'style') env.styles.set(name, value ?? '')
    else if (def[2] === 'append style') env.styles.set(name, old ? `${old}, ${value ?? ''}` : (value ?? ''))
    else if (def[2] === 'prefix style') env.styles.set(name, old ? `${value ?? ''}, ${old}` : (value ?? ''))
    else if (def[2] === 'try') {
      if (old !== undefined) applyOpts(env, parseOpts(old), mode, notes, depth + 1)
    } else throw new ParseFail(tr('La definición «{0}» no se admite.', key))
    return
  }
  const style = env.styles.get(key)
  if (style !== undefined) {
    applyOpts(env, parseOpts(style.replaceAll('#1', () => value ?? '')), mode, notes, depth + 1)
    return
  }

  switch (key) {
    case 'style':
      return applyOpts(env, parseOpts(value ?? ''), mode, notes, depth + 1)
    case 'color':
      look.color = color(value ?? '')
      return
    case 'draw':
      look.drawOn = value !== 'none'
      if (value !== null && value !== 'none') look.stroke = color(value)
      return
    case 'fill':
      look.fillOn = value !== 'none'
      if (value !== null && value !== 'none') look.fill = color(value)
      return
    case 'text':
      look.text = color(value ?? '')
      return
    case 'line width':
      look.lineWidth = Number((length(value, CM_PER_PT) / CM_PER_PT).toFixed(3))
      return
    case 'opacity':
      look.opacity = Math.min(Math.max(number(value), 0), 1)
      return
    case 'draw opacity':
      look.drawOpacity = number(value)
      return
    case 'fill opacity':
      look.fillOpacity = number(value)
      return
    case '>': {
      const t = tipOf(value ?? '', notes)
      look.tip = t === '>' ? 'to' : t
      return
    }
    case 'arrows': {
      const a = arrow(value ?? '', notes)
      if (!a) throw new ParseFail(tr('La flecha «{0}» no se admite.', value ?? ''))
      ;[look.start, look.end] = a
      return
    }
    case 'font': {
      const size = /\\([A-Za-z]+)/g
      for (const m of (value ?? '').matchAll(size)) {
        if (Object.hasOwn(FONT_PT, m[1])) look.font = m[1] as FontSize
        else if (m[1] === 'Huge') look.font = 'huge'
        else if (m[1] !== 'normalfont') notes.add(`font=\\${m[1]}`)
      }
      return
    }
    case 'rounded corners':
      look.corners = value === null ? 4 * CM_PER_PT : length(value, CM_PER_PT)
      return
    case 'circle':
    case 'ellipse':
    case 'rectangle':
      ext.set('shape', key)
      return
    case 'shape':
      if (value !== 'circle' && value !== 'ellipse' && value !== 'rectangle')
        throw new ParseFail(tr('La forma «{0}» no se admite.', value ?? ''))
      ext.set('shape', value)
      return
    case 'shift':
      if (/^\([^,:]+\)$/.test(value ?? '')) throw new ParseFail(tr('Mover hasta un nodo (shift) no se admite.'))
      move(((p) => shiftMat(p.x, p.y))(optPoint(env, value ?? '')))
      return
    case 'xshift':
      return move(shiftMat(length(value, CM_PER_PT), 0))
    case 'yshift':
      return move(shiftMat(0, length(value, CM_PER_PT)))
    case 'scale':
      return move(scaleMat(number(value), number(value)))
    case 'xscale':
      return move(scaleMat(number(value), 1))
    case 'yscale':
      return move(scaleMat(1, number(value)))
    case 'rotate':
      return move(rotateMat(number(value)))
    case 'rotate around': {
      const m = /^([^:]+):(\(.*\))$/s.exec(value ?? '')
      if (!m) throw new ParseFail(tr('No se entiende el giro «{0}».', value ?? ''))
      const c = optPoint(env, m[2])
      return move(mul(mul(shiftMat(c.x, c.y), rotateMat(number(m[1]))), shiftMat(-c.x, -c.y)))
    }
    case 'x':
    case 'y': {
      const v = (value ?? '').trim()
      const p = v.startsWith('(')
        ? optPoint({ ...env, ux: { x: 1, y: 0 }, uy: { x: 0, y: 1 } }, v)
        : ((l) => (key === 'x' ? { x: l, y: 0 } : { x: 0, y: l }))(length(v, 1))
      env[key === 'x' ? 'ux' : 'uy'] = p
      return
    }
  }
  // Estilos de circuitikz.
  const kind = /^(american|european)(?: (voltages|currents|resistors))?$/.exec(key)
  const set = /^(?:\/tikz\/)?circuitikz\/(voltage|current|resistor)$/.exec(key)
  if (kind || (set && /^(american|european)$/.test(value ?? ''))) {
    const on = (kind ? kind[1] : value) === 'american'
    const what = kind ? kind[2] : set![1]
    const c = { ...env.circuit }
    if (!what || what.startsWith('v')) c.v = on
    if (!what || what.startsWith('c')) c.i = on
    if (!what || what.startsWith('r')) c.r = on
    env.circuit = c
    return
  }
  const width = LINE_WIDTHS.find((w) => w.name === key)
  if (width) {
    look.lineWidth = width.pt
    return
  }
  const base = key.replace(/^(densely|loosely) /, '')
  if (Object.hasOwn(DASHES, base)) {
    look.dash = DASHES[base]
    if (base !== key) notes.add(key)
    return
  }
  if (Object.hasOwn(POSITIONS, key)) {
    ext.set('pos', POSITIONS[key])
    return
  }
  // Colocación: `right`, `right=2pt`, `right=of a`, `right=1cm of a`, `right of=a`.
  if (Object.hasOwn(DIRS, key)) {
    const of = /^(.*?)\s*\bof\s+(.+)$/s.exec(value ?? '')
    if (of) {
      ext.set('place', key)
      ext.set('place of', of[2].trim())
      ext.set('place by', of[1] === '' ? null : of[1])
      ext.delete('old place')
      return
    }
    const d = DIRS[key]
    ext.set('anchor', d.anchor)
    if (value !== null) {
      const k = length(value, CM_PER_PT) * (d.x !== 0 && d.y !== 0 ? Math.SQRT1_2 : 1)
      move(shiftMat(d.x * k, d.y * k))
    }
    return
  }
  const oldOf = / of$/.test(key) ? key.slice(0, -3) : ''
  if (Object.hasOwn(DIRS, oldOf)) {
    ext.set('place', oldOf)
    ext.set('place of', (value ?? '').trim())
    ext.set('old place', '')
    return
  }
  if (EXTRAS.has(key)) {
    // Un nodo puede llevar varias etiquetas: se guardan juntas.
    const prev = key === 'label' ? ext.get(key) : null
    ext.set(key, prev ? `${prev}\0${value ?? ''}` : value)
    return
  }
  const a = value === null ? arrow(key, notes) : null
  if (a) {
    ;[look.start, look.end] = a
    return
  }
  if (value === null) {
    const c = parseColor(key, env.colors)
    if (c !== null) {
      look.color = c
      return
    }
  }
  if (SILENT.has(key) || /^every /.test(key)) return
  if (DROPPED.has(key)) {
    notes.add(value === null ? key : `${key}=${value}`)
    return
  }
  throw new ParseFail(tr('La opción «{0}» no se admite.', key))
}

/** Aplica un estilo automático (`every node`…) si está definido. */
export function applyEvery(env: Env, name: string, mode: Mode, notes: Set<string>): void {
  const s = env.styles.get(name)
  if (s !== undefined) applyOpts(env, parseOpts(s), mode, notes, 1)
}

/** Estilo de la aplicación. */
export function toStyle(look: Look): Style {
  const tip = (t: Tip): ArrowTip => (t === '>' ? look.tip : t)
  const own = look.drawOn ? look.drawOpacity : look.fillOn ? look.fillOpacity : 1
  return {
    stroke: look.drawOn ? (look.stroke ?? look.color) : null,
    fill: look.fillOn ? (look.fill ?? look.color) : null,
    lineWidth: look.lineWidth,
    dash: look.dash,
    opacity: Number((look.opacity * own).toFixed(4)),
    textColor: look.text ?? look.color,
    arrowStart: tip(look.start),
    arrowEnd: tip(look.end)
  }
}
