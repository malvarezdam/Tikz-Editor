// \node y etiquetas → rect, elipse o texto.
import type { Element, FontSize, Point, TextAnchor } from '@/model/types'
import { FONT_PT, makeEllipse, makeImage, makeRect, makeText, newId } from '@/model/defaults'
import type { NodeShape } from '@/model/anchors'
import { nodeShape, round6, textSize } from '@/model/geom'
import { rotatePoint } from '@/model/pathgeom'
import { normalizeDeg } from '@/model/props'
import type { NodeSpec, Opt } from './ast'
import { anchorOffset, anchorPoint, lookup, resolve, type Named, type Names } from './coords'
import { applyEvery, applyOpts, CM_PER_PT, cloneEnv, DIRS, length, number, toStyle, type Env } from './env'
import { planImage, type ImagePlan } from './images'
import { ParseFail, scanTop, unbrace } from './lexer'
import { IDENTITY, mul, parts } from './matrix'
import { parseOpts } from './optparse'
import { tr } from '../../../shared/i18n'

/** Tamaño de un texto en cm. */
export type Measure = (text: string, fontPt: number) => { w: number; h: number }

/** Medida aproximada, sin navegador: cada orden de LaTeX cuenta como una letra. */
export const roughMeasure: Measure = (text, pt) => {
  const lines = text.split('\n').map((l) => l.replace(/\\[A-Za-z]+/g, 'x').replace(/[${}^_\\]/g, ''))
  const sizes = lines.map((l) =>
    l.trim() === '' ? { w: 0, h: text === '' ? 0 : 1.2 * pt * CM_PER_PT } : textSize(l, pt)
  )
  return { w: Math.max(...sizes.map((s) => s.w)), h: sizes.reduce((a, s) => a + s.h, 0) }
}

/** Texto de un nodo → texto de la aplicación: `\\` pasa a salto de línea y `\%` a `%` (fuera de fórmulas). */
export function plainText(tex: string): string {
  let out = ''
  let math = false
  const s = tex.replace(/\s+/g, ' ')
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2)
    if (two === '\\\\' && !math) {
      out = out.trimEnd() + '\n'
      i++
      const skip = /^\s*(\[[^\]]*\])?\s*/.exec(s.slice(i + 1))
      i += skip?.[0].length ?? 0
    } else if (!math && ['\\%', '\\#', '\\&'].includes(two)) {
      out += two[1]
      i++
    } else if (s[i] === '\\') {
      out += two
      i++
    } else {
      if (s[i] === '$') math = !math
      out += s[i]
    }
  }
  return out.trim()
}

/** Reparte el texto en líneas de como mucho `w` cm, sin cortar fórmulas. */
function wrapText(text: string, w: number, size: (t: string) => number): string {
  return text
    .split('\n')
    .map((line) => {
      const words = line.match(/(?:\$[^$]*\$|[^\s$])+/g) ?? []
      let cur = ''
      const out: string[] = []
      for (const word of words) {
        const next = cur === '' ? word : `${cur} ${word}`
        if (cur !== '' && size(next) > w) {
          out.push(cur)
          cur = word
        } else cur = next
      }
      return [...out, cur].join('\n')
    })
    .join('\n')
}

/** Un nodo ya interpretado, a falta de colocarlo. */
export interface NodePlan {
  spec: NodeSpec
  env: Env
  text: string
  /** El nodo contiene una imagen en vez de texto. */
  image: ImagePlan | null
  /** Giro y desplazamiento de sus propias opciones. */
  rot: number
  /** Cuánto se agrandan la caja y la letra: `scale` del nodo y, con `transform shape`, el de la figura. */
  k: number
  dx: number
  dy: number
  /** Posición a lo largo del tramo (0 a 1), si la dice. */
  pos: number | null
  anchor: string | null
  /** Con borde, relleno o tamaño mínimo: es una figura y no un texto suelto. */
  shaped: boolean
}

/** Letra más parecida a `font` agrandada `k` veces. */
function scaledFont(font: FontSize, k: number, notes: Set<string>): FontSize {
  const pt = FONT_PT[font] * k
  const names = Object.keys(FONT_PT) as FontSize[]
  const best = names.reduce((a, b) => (Math.abs(FONT_PT[b] - pt) < Math.abs(FONT_PT[a] - pt) ? b : a))
  if (Math.abs(FONT_PT[best] / pt - 1) > 0.1) notes.add(tr('tamaño exacto de la letra en nodos con scale'))
  return best
}

/** Transformación de fuera que afecta al nodo entero: solo con `transform shape`. */
export function shapeMat(outer: Env, ext: Env['ext']): Env['m'] {
  const on = ext.has('transform shape') && ext.get('transform shape') !== 'false'
  return on ? { ...outer.m, e: 0, f: 0 } : IDENTITY
}

export function planNode(spec: NodeSpec, outer: Env, notes: Set<string>, isEdge = false): NodePlan {
  const env = cloneEnv(outer)
  // Un nodo hereda colores y grosores, pero no si se dibuja o se rellena, ni las opciones del camino.
  Object.assign(env.look, { drawOn: false, fillOn: false, start: 'none', end: 'none' })
  for (const k of [...env.ext.keys()])
    if (!['node distance', 'on grid', 'auto', 'swap', 'transform shape'].includes(k)) env.ext.delete(k)
  env.m = IDENTITY
  if (spec.text !== null) applyEvery(env, 'every node', 'node', notes)
  if (isEdge) applyEvery(env, 'every edge node', 'node', notes)
  applyOpts(env, spec.opts, 'node', notes)
  const { ext } = env
  const m = mul(shapeMat(outer, ext), env.m)
  const t = parts(m)
  if (!t || t.flip) throw new ParseFail(tr('Esta transformación de un nodo no se admite.'))
  if (Math.abs(t.sx - t.sy) > 1e-6) notes.add(tr('scale distinto en x e y en un nodo'))
  const k = Math.sqrt(t.sx * t.sy)
  const shaped =
    env.look.drawOn || env.look.fillOn || ['minimum width', 'minimum height', 'minimum size'].some((k) => ext.has(k))
  const image = planImage(spec.text ?? '', env.images)
  if (image && ext.has('text width')) throw new ParseFail(tr('Una imagen en un nodo con `text width` no se admite.'))
  if (image) Object.assign(image, { w: image.w * k, h: image.h * k })
  const text = image ? '' : plainText(spec.text ?? '')
  if (Math.abs(k - 1) > 1e-6 && text !== '') env.look.font = scaledFont(env.look.font as FontSize, k, notes)
  return {
    spec,
    env,
    text,
    image,
    rot: normalizeDeg(t.rot),
    k,
    dx: m.e,
    dy: m.f,
    pos: ext.has('pos') ? number(ext.get('pos'), tr('posición')) : null,
    anchor: ext.get('anchor') ?? null,
    shaped
  }
}

const TEXT_ANCHORS = new Set(
  Object.values(DIRS)
    .map((d) => d.anchor)
    .concat('center')
)
/** `mid west` y `base east` se quedan en `west` y `east`. */
function textAnchor(a: string): TextAnchor {
  const s = a.replace(/^(mid|base) ?/, '') || 'center'
  if (!TEXT_ANCHORS.has(s)) throw new ParseFail(tr('El ancla «{0}» no se admite en un texto.', a))
  return s as TextAnchor
}

/** Dónde se pone según `right=of a`, y qué ancla queda ahí. null si no lleva esa opción. */
function placed(plan: NodePlan, names: Names): { at: Point; anchor: string } | null {
  const { ext } = plan.env
  const where = ext.get('place')
  if (!where) return null
  const ref = (ext.get('place of') ?? '').replace(/^\(|\)$/g, '')
  const d = DIRS[where]
  const dist = (s: string | null | undefined): [number, number] => {
    const m = unbrace(s ?? ext.get('node distance') ?? '1cm').split(/\s+and\s+/)
    const v = length(m[0], 1)
    return [m[1] === undefined ? v : length(m[1], 1), v]
  }
  const [name, own] = ((i) => (i < 0 ? [ref, null] : [ref.slice(0, i), ref.slice(i + 1)]))(ref.indexOf('.'))
  const n = lookup(names, name)
  if (ext.has('old place')) {
    const k = dist(null)[1] * (d.x !== 0 && d.y !== 0 ? Math.SQRT1_2 : 1)
    const c = own === null ? n.shape.center : anchorPoint(n, own)
    return { at: { x: c.x + d.x * k, y: c.y + d.y * k }, anchor: 'center' }
  }
  const [dx, dy] = dist(ext.get('place by'))
  const grid = ext.has('on grid') && ext.get('on grid') !== 'false'
  const facing = Object.values(DIRS).find((o) => o.x === -d.x && o.y === -d.y)!.anchor
  const from = own !== null ? anchorPoint(n, own) : grid ? n.shape.center : anchorPoint(n, facing)
  return { at: { x: from.x + d.x * dx, y: from.y + d.y * dy }, anchor: grid ? 'center' : d.anchor }
}

/** Sitio que ocupa una imagen, contando su `angle`. */
function turnedSize({ w, h, angle }: ImagePlan): { w: number; h: number } {
  const t = (angle * Math.PI) / 180
  const [c, s] = [Math.abs(Math.cos(t)), Math.abs(Math.sin(t))]
  return { w: w * c + h * s, h: w * s + h * c }
}

/** Tamaño de la figura de un nodo: medio ancho y medio alto. */
function size(plan: NodePlan, measure: Measure): { kind: NodeShape['kind']; hw: number; hh: number; text: string } {
  const { ext, look } = plan.env
  const pt = FONT_PT[look.font]
  const get = (...keys: string[]): string | null | undefined => {
    const k = keys.find((q) => ext.has(q))
    return k === undefined ? undefined : ext.get(k)
  }
  const cm = (src: string | null | undefined, or: number): number =>
    src === undefined ? or : length(src, CM_PER_PT, tr('medida')) * plan.k
  const em = pt * CM_PER_PT
  const sepX = cm(get('inner xsep', 'inner sep'), em / 3)
  const sepY = cm(get('inner ysep', 'inner sep'), em / 3)
  let text = plan.text
  let content = plan.image ? turnedSize(plan.image) : measure(text, pt)
  const tw = ext.get('text width')
  if (tw) {
    const w = length(tw, CM_PER_PT) * plan.k
    text = wrapText(text, w, (s) => measure(s, pt).w)
    content = { w, h: measure(text, pt).h }
  }
  const minW = cm(get('minimum width', 'minimum size'), 0) / 2
  const minH = cm(get('minimum height', 'minimum size'), 0) / 2
  const w = content.w / 2 + sepX
  const h = content.h / 2 + sepY
  const shape = ext.get('shape')
  if (shape === 'circle') {
    const r = Math.max(Math.hypot(w, h), minW, minH)
    return { kind: 'ellipse', hw: r, hh: r, text }
  }
  if (shape === 'ellipse')
    return { kind: 'ellipse', hw: Math.max(w * Math.SQRT2, minW), hh: Math.max(h * Math.SQRT2, minH), text }
  return { kind: 'rect', hw: Math.max(w, minW), hh: Math.max(h, minH), text }
}

export interface MadeNode {
  /** null = no se ve nada (sin texto ni figura). */
  el: Element | null
  shape: NodeShape
  extra: Element[]
}

/** Crea el elemento con su ancla en `at` (salvo que el nodo diga otra posición). */
export function buildNode(
  plan: NodePlan,
  at: Point,
  outer: Env,
  names: Names,
  measure: Measure,
  notes: Set<string>,
  autoAnchor = 'center'
): MadeNode {
  const { spec, env } = plan
  const { look } = env
  const rel = placed(plan, names)
  let p = rel?.at ?? (spec.at ? resolve(spec.at, outer, names, at).p : at)
  p = { x: p.x + plan.dx, y: p.y + plan.dy }
  const anchor = plan.anchor ?? rel?.anchor ?? autoAnchor
  const style = { ...toStyle(look), arrowStart: 'none' as const, arrowEnd: 'none' as const }
  const s = size(plan, measure)
  let el: Element | null = null
  let shape: NodeShape
  if (!plan.shaped && s.text !== '') {
    el = { ...makeText(p, s.text), anchor: textAnchor(anchor), fontSize: look.font as FontSize }
    el.style = { ...style, stroke: null, fill: null, lineWidth: 0.4, dash: 'solid', opacity: look.opacity }
    if (plan.rot !== 0) el.rotate = plan.rot
    shape = nodeShape(el)!
  } else {
    const o = anchorOffset(s, anchor)
    if (!o) throw new ParseFail(tr('El ancla «{0}» no se admite.', anchor))
    const c = rotatePoint({ x: p.x - o.x, y: p.y - o.y }, p, plan.rot)
    shape = { kind: s.kind, center: c, hw: s.hw, hh: s.hh, rot: plan.rot }
    if (plan.shaped) {
      el =
        s.kind === 'ellipse'
          ? { ...makeEllipse(c, s.hw, s.hh), text: s.text, fontSize: look.font, style }
          : {
              ...makeRect(c, 2 * s.hw, 2 * s.hh),
              radius: Math.min(look.corners, s.hw, s.hh),
              text: s.text,
              fontSize: look.font,
              style
            }
      if (plan.rot !== 0 && !(s.kind === 'ellipse' && s.hw === s.hh)) el.rotate = plan.rot
    }
  }
  const extra: Element[] = []
  const { image } = plan
  if (image) {
    const c = shape.center
    const off = rotatePoint({ x: p.x - c.x, y: p.y - c.y }, { x: 0, y: 0 }, -plan.rot)
    if (image.guess && (Math.abs(off.y) > 1e-6 || (image.angle !== 0 && Math.abs(off.x) > 1e-6)))
      throw new ParseFail(tr('Falta la imagen «{0}» y sin ella no se sabe dónde va.', image.file))
    const im = makeImage({ x: round6(c.x), y: round6(c.y) }, round6(image.w), image.ratio, image.file, image.data)
    im.h = round6(image.h)
    im.keep = image.keep
    im.style.opacity = style.opacity
    const rot = normalizeDeg(plan.rot + image.angle)
    if (rot !== 0) im.rotate = rot
    const framed = look.drawOn || look.fillOn
    const tight = s.kind === 'rect' && look.corners === 0 && image.angle === 0 && Math.abs(2 * s.hw - image.w) < 1e-4
    if (el && framed && !(tight && Math.abs(2 * s.hh - image.h) < 1e-4)) {
      if (image.guess)
        throw new ParseFail(tr('Falta la imagen «{0}» y sin ella no se sabe el tamaño de su marco.', image.file))
      // Marco con margen o de otra forma: una figura detrás de la imagen.
      el.group = im.group = newGroup()
      extra.push(im)
    } else {
      if (framed) im.style = style
      el = im
    }
  }
  const label = env.ext.get('label')
  for (const l of label?.split('\0') ?? [])
    extra.push(...labelNodes(l, { ...env, m: outer.m }, shape, names, measure, notes))
  return { el, shape, extra }
}

/** Opción `label={[opciones]30:texto}`. */
function labelNodes(
  src: string,
  env: Env,
  shape: NodeShape,
  names: Names,
  measure: Measure,
  notes: Set<string>
): Element[] {
  let s = src.trim()
  let opts: Opt[] = []
  const m = /^\[((?:[^[\]]|\[[^\]]*\])*)\]/.exec(s)
  if (m) {
    opts = parseOpts(m[1])
    s = s.slice(m[0].length)
  }
  const colon = scanTop(s, 0, (i) => s[i] === ':' || s[i] === '$')
  const where = s[colon] === ':' ? s.slice(0, colon).trim() : 'above'
  const text = unbrace(s[colon] === ':' ? s.slice(colon + 1) : s)
  const named: Named = { shape, id: null, raw: false, node: true }
  const dir = DIRS[where]
  let at: Point
  let anchor: string
  if (where === 'center') {
    at = shape.center
    anchor = 'center'
  } else if (dir) {
    at = anchorPoint(named, Object.values(DIRS).find((o) => o.x === -dir.x && o.y === -dir.y)!.anchor)
    anchor = dir.anchor
  } else {
    const deg = number(where, tr('posición de la etiqueta'))
    at = anchorPoint(named, String(deg))
    anchor = anchorFor(deg)
  }
  const base = cloneEnv(env)
  base.look.text = undefined
  base.look.color = '#000000'
  base.look.font = 'normalsize'
  const plan = planNode({ opts, name: null, at: null, text }, base, notes)
  const made = buildNode(plan, at, env, names, measure, notes, anchor)
  return made.el ? [made.el] : []
}

/** Ancla de una etiqueta puesta en la dirección `deg`: la del lado contrario. */
function anchorFor(deg: number): string {
  const a = ((deg % 360) + 360) % 360
  const names = ['west', 'south west', 'south', 'south east', 'east', 'north east', 'north', 'north west']
  // TikZ solo usa las diagonales lejos de los ejes.
  const near = Math.round(a / 90) * 90
  return Math.abs(a - near) <= 2 ? names[(near / 45) % 8] : names[(Math.floor(a / 90) * 2 + 1) % 8]
}

/** Grupo nuevo para lo que sale de una sola orden. */
export function newGroup(): string {
  return `g${newId()}`
}
