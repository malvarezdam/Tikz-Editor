// Repaso de una figura: lo que suele estropearla y no se ve en el código. Geometría aproximada, sin compilar.
import type { Element, Point, SymbolElement, TextAnchor } from '@/model/types'
import { FONT_PT, makeText } from '@/model/defaults'
import { connectorGeomOf, elementBox, textSize, unionBox, type Box } from '@/model/geom'
import { arcOutline } from '@/model/miscgeom'
import { curvePoints, distToPolyline, labelPoint, sampleBezier } from '@/model/pathgeom'
import { SYMBOL_GROUPS } from '@/symbols/library'
import { labelSpot, pinPoint, symbolDef } from '@/symbols/symbol'
import { tr } from '../shared/i18n'

/** Hueco (cm) entre un punto y su texto en un nodo de TikZ. */
const SEP = 0.117
/** Más ancha que esto (cm), no cabe en una página. */
const MAX_WIDTH = 16
/** Símbolos cuyos terminales deben llevar cable. */
const WIRED = new Set(
  SYMBOL_GROUPS.filter((g) => ['circuitos', 'logica'].includes(g.id)).flatMap((g) => g.items.map((s) => s.id))
)

const n = (v: number): string => String(Number(v.toFixed(2)))
const at = (p: Point): string => `(${n(p.x)},${n(p.y)})`
const mid = (b: Box): Point => ({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 })
const shrink = (b: Box, k: number): Box => {
  const [dx, dy] = [((b.maxX - b.minX) * k) / 2, ((b.maxY - b.minY) * k) / 2]
  return { minX: b.minX + dx, minY: b.minY + dy, maxX: b.maxX - dx, maxY: b.maxY - dy }
}
const inside = (p: Point, b: Box): boolean => p.x > b.minX && p.x < b.maxX && p.y > b.minY && p.y < b.maxY
const overlap = (a: Box, b: Box): boolean =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.03 &&
  Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 0.03

interface Label {
  text: string
  box: Box
  owner: Element
}

/** Textos de la figura y la caja que ocupa cada uno. */
function labels(els: Element[]): Label[] {
  return els.flatMap((el): Label[] => {
    if (!('text' in el) || el.text === '') return []
    const put = (p: Point, anchor: TextAnchor): Label[] => {
      const box = elementBox({ ...makeText(p, el.text), anchor, fontSize: el.fontSize })
      return [{ text: el.text, box, owner: el }]
    }
    if (el.type === 'text') return [{ text: el.text, box: elementBox(el), owner: el }]
    if (el.type === 'symbol') {
      const s = labelSpot(el)
      return put(s.at, s.anchor)
    }
    if (el.type === 'dot') return put({ x: el.pos.x + SEP, y: el.pos.y + SEP }, 'south west')
    if (el.type === 'rect' || el.type === 'ellipse') return put(el.center, 'center')
    // La de una función va en su extremo, fuera de la curva.
    if (el.type === 'func') return []
    const p = el.type === 'connector' ? connectorGeomOf(el, els)?.label : labelPoint(el)
    return p ? put({ x: p.x, y: p.y + SEP }, 'south') : []
  })
}

/** Trazo de un elemento como polilínea. */
function stroke(el: Element, els: Element[]): Point[] {
  if (el.type === 'line') return el.closed ? [...el.points, el.points[0]] : el.points
  if (el.type === 'curve') return curvePoints(el)
  if (el.type === 'arc') return arcOutline(el)
  if (el.type !== 'connector') return []
  const g = connectorGeomOf(el, els)
  if (!g) return []
  return g.kind === 'poly' ? g.pts : sampleBezier(...g.pts)
}

/** Puntos a lo largo de una polilínea, cada 0,05 cm como mucho. */
function walk(pts: Point[]): Point[] {
  return pts.slice(1).flatMap((b, i) => {
    const a = pts[i]
    const k = Math.min(400, Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05)))
    return Array.from({ length: k + 1 }, (_, j) => ({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k }))
  })
}

const nameOf = (el: Element): string =>
  el.name ??
  (el.type === 'symbol' ? `${el.symbol} ${at(el.center)}` : 'text' in el && el.text !== '' ? `«${el.text}»` : el.type)

export function lint(all: Element[]): string[] {
  const els = all.filter((e) => !e.hidden)
  const out = new Set<string>()
  const texts = labels(els)
  const strokes = els
    .map((el) => ({ el, pts: stroke(el, els) }))
    .filter((s) => s.pts.length > 1 && s.el.style.stroke !== null)

  /** ¿Tapa `o` esa línea? Una figura rellena, si se dibuja después; los conectores se dibujan al final. */
  const covers = (o: Element, line: Element): boolean =>
    (o.type === 'rect' || o.type === 'ellipse') &&
    o.style.fill !== null &&
    line.type !== 'connector' &&
    els.indexOf(o) > els.indexOf(line)

  texts.forEach((a, i) => {
    for (const b of texts.slice(i + 1))
      if (overlap(a.box, b.box))
        out.add(tr('Textos encimados: «{0}» y «{1}», cerca de {2}.', a.text, b.text, at(mid(a.box))))
    const core = shrink(a.box, 0.3)
    for (const s of strokes)
      if (s.el !== a.owner && !covers(a.owner, s.el) && walk(s.pts).some((p) => inside(p, core)))
        out.add(tr('Una línea atraviesa el texto «{0}», cerca de {1}.', a.text, at(mid(a.box))))
    for (const el of els)
      if (el.type === 'symbol' && el !== a.owner && overlap(core, shrink(elementBox(el), 0.3)))
        out.add(tr('El texto «{0}» cae encima de {1}.', a.text, nameOf(el)))
    const o = a.owner
    if (o.type === 'rect' || o.type === 'ellipse') {
      const room = o.type === 'rect' ? { w: o.w, h: o.h } : { w: o.rx * 1.6, h: o.ry * 1.6 }
      const size = textSize(o.text, FONT_PT[o.fontSize])
      if (size.w > room.w + 0.05 || size.h > room.h + 0.05) out.add(tr('El texto «{0}» no cabe en su figura.', o.text))
    }
  })

  // Cables y flechas que pasan por encima de algo a lo que no llegan.
  const solid = els.filter((e) => e.type === 'symbol' || ((e.type === 'rect' || e.type === 'ellipse') && e.text !== ''))
  for (const s of strokes) {
    if (s.el.type !== 'connector' && s.el.type !== 'line') continue
    const ends = [s.pts[0], s.pts[s.pts.length - 1]]
    for (const o of solid) {
      if (s.el.type === 'connector' && (s.el.from === o.id || s.el.to === o.id) && o.type !== 'symbol') continue
      if (covers(o, s.el)) continue
      const core = shrink(elementBox(o), 0.4)
      if (!ends.some((p) => inside(p, core)) && walk(s.pts).some((p) => inside(p, core)))
        out.add(tr('Una línea pasa por encima de {0}.', nameOf(o)))
    }
  }

  // Terminales sin cable, y cables que se quedan cerca.
  const syms = els.filter((e): e is SymbolElement => e.type === 'symbol')
  const joints = els.flatMap((e) =>
    e.type === 'dot' ? [e.pos] : e.type === 'ellipse' && e.rx < 0.12 ? [e.center] : []
  )
  for (const el of syms) {
    const loose: string[] = []
    for (const pin of Object.keys(symbolDef(el).pins)) {
      const p = pinPoint(el, pin)
      const other = syms.some(
        (s) =>
          s !== el &&
          Object.keys(symbolDef(s).pins).some((q) => Math.hypot(pinPoint(s, q).x - p.x, pinPoint(s, q).y - p.y) < 0.02)
      )
      const near = Math.min(
        ...strokes.map((s) => distToPolyline(p, s.pts, false)),
        ...joints.map((j) => Math.hypot(j.x - p.x, j.y - p.y))
      )
      if (other || near < 0.02) continue
      if (near < 0.2)
        out.add(tr('Un cable se queda a {0} cm del terminal {1}.', n(near), `${nameOf(el)}, ${pin} ${at(p)}`))
      else if (WIRED.has(el.symbol)) loose.push(pin)
    }
    if (loose.length > 0) out.add(tr('Terminales sin cable en {0}: {1}.', nameOf(el), loose.join(', ')))
  }

  // Figuras con texto que se montan unas en otras sin estar una dentro de otra. De un símbolo cuenta el cuerpo, no las patas.
  const boxes = solid.map((e) => ({ e, b: shrink(elementBox(e), e.type === 'symbol' ? 0.5 : 0.1) }))
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const within = (p: Box, q: Box): boolean =>
        p.minX >= q.minX && p.maxX <= q.maxX && p.minY >= q.minY && p.maxY <= q.maxY
      if (overlap(a.b, b.b) && !within(a.b, b.b) && !within(b.b, a.b))
        out.add(tr('Se montan {0} y {1}.', nameOf(a.e), nameOf(b.e)))
    }
  })

  const total = unionBox([
    ...els.filter((e) => e.type !== 'raw').map((e) => elementBox(e, els)),
    ...texts.map((l) => l.box)
  ])
  if (total && total.maxX - total.minX > MAX_WIDTH)
    out.add(tr('La figura mide {0} cm de ancho: no cabe en una página.', n(total.maxX - total.minX)))
  return [...out]
}
