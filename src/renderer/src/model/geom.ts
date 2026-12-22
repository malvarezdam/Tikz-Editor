import type {
  ConnectorElement,
  Element,
  EllipseElement,
  ImageElement,
  Point,
  RawElement,
  RectElement,
  SymbolElement,
  TextElement
} from './types'
import { pinPoint } from '@/symbols/symbol'
import { FONT_PT } from './defaults'
import { PT_PER_CM } from '@/canvas/viewport'
import { curvePoints, distToPolyline, pointInPolygon, pointsBox, rotatePoint, sampleBezier } from './pathgeom'
import { connectorGeom, type ConnectorGeom, type NodeShape } from './anchors'
import { funcOutline, funcPieces } from './funcgeom'
import { arcOutline, distToGrid, dotRadius, gridBox } from './miscgeom'

/** Caja alineada a los ejes, en cm (y hacia arriba: maxY es el borde superior). */
export interface Box {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Redondea a 6 decimales para no acumular error de coma flotante. Nunca devuelve -0. */
export function round6(v: number): number {
  const r = Number(v.toFixed(6))
  return r === 0 ? 0 : r
}

export function boxFromPoints(a: Point, b: Point): Box {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y)
  }
}

/** Agranda la caja `d` cm por cada lado (d negativo la encoge). */
export function expandBox(b: Box, d: number): Box {
  return { minX: b.minX - d, minY: b.minY - d, maxX: b.maxX + d, maxY: b.maxY + d }
}

export function pointInBox(p: Point, b: Box): boolean {
  return p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY
}

export function boxContains(outer: Box, inner: Box): boolean {
  return inner.minX >= outer.minX && inner.maxX <= outer.maxX && inner.minY >= outer.minY && inner.maxY <= outer.maxY
}

export function unionBox(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null
  return {
    minX: Math.min(...boxes.map((b) => b.minX)),
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    maxY: Math.max(...boxes.map((b) => b.maxY))
  }
}

/**
 * Tamaño aproximado de un texto en cm, sin medir fuentes: 0.5 em por carácter y 1.2 em de alto. Una orden de LaTeX cuenta
 * como una letra, y los signos que no se ven (`$ { } ^ _`), nada.
 */
export function textSize(text: string, fontPt: number): { w: number; h: number } {
  const em = fontPt / PT_PER_CM
  const lines = text.split('\n').map((l) => l.replace(/\\[A-Za-z]+ ?/g, 'x').replace(/[${}^_\\]/g, ''))
  return { w: Math.max(...lines.map((l) => l.length), 1) * 0.5 * em, h: 1.2 * em * lines.length }
}

function textBox(el: TextElement): Box {
  const { w, h } = textSize(el.text, FONT_PT[el.fontSize])
  let cx = el.pos.x
  let cy = el.pos.y
  if (el.anchor.includes('west')) cx += w / 2
  if (el.anchor.includes('east')) cx -= w / 2
  if (el.anchor.includes('north')) cy -= h / 2
  if (el.anchor.includes('south')) cy += h / 2
  return { minX: cx - w / 2, minY: cy - h / 2, maxX: cx + w / 2, maxY: cy + h / 2 }
}

/** Figuras que en TikZ pueden ser un nodo: giran sobre sí mismas y admiten conectores. */
export type Rotatable = RectElement | EllipseElement | TextElement | ImageElement | SymbolElement

/** Elementos que se pueden girar (`rotate`): rect, elipse, imagen y texto, que TikZ gira como nodo o como figura. */
export function isRotatable(el: Element): el is Rotatable {
  return ['rect', 'ellipse', 'text', 'image', 'symbol'].includes(el.type)
}

/** Punto alrededor del cual gira: el centro (rect, elipse) o el punto de anclaje del texto (`at`), como en TikZ. */
export function rotationPivot(el: Rotatable): Point {
  return el.type === 'text' ? el.pos : el.center
}

/** Caja sin girar de un rect, una elipse o un texto. */
export function localBox(el: Rotatable): Box {
  if (el.type === 'text') return textBox(el)
  const hw = el.type === 'ellipse' ? el.rx : el.w / 2
  const hh = el.type === 'ellipse' ? el.ry : el.h / 2
  return { minX: el.center.x - hw, minY: el.center.y - hh, maxX: el.center.x + hw, maxY: el.center.y + hh }
}

/** Caja alineada a los ejes de un rect, una elipse o un texto, ya girado `rotate` grados. */
function rotatedBox(el: Rotatable): Box {
  const b = localBox(el)
  const rot = el.rotate ?? 0
  if (rot === 0) return b
  if (el.type === 'ellipse') {
    // Caja exacta de la elipse girada.
    const a = (rot * Math.PI) / 180
    const hw = Math.hypot(el.rx * Math.cos(a), el.ry * Math.sin(a))
    const hh = Math.hypot(el.rx * Math.sin(a), el.ry * Math.cos(a))
    return { minX: el.center.x - hw, minY: el.center.y - hh, maxX: el.center.x + hw, maxY: el.center.y + hh }
  }
  const pv = rotationPivot(el)
  const corners = [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.maxX, y: b.maxY },
    { x: b.minX, y: b.maxY }
  ]
  return pointsBox(corners.map((p) => rotatePoint(p, pv, rot)))
}

/** Elementos a los que se puede enganchar un conector. */
export function isConnectable(el: Element): boolean {
  return isRotatable(el)
}

/** Forma de borde de un nodo (el texto cuenta como su caja). Un símbolo: el punto de su terminal `pin`. Otros tipos: null. */
export function nodeShape(el: Element, pin?: string): NodeShape | null {
  if (el.type === 'symbol') return { kind: 'rect', center: pinPoint(el, pin), hw: 0, hh: 0 }
  if (el.type === 'rect' || el.type === 'image')
    return { kind: 'rect', center: el.center, hw: el.w / 2, hh: el.h / 2, rot: el.rotate ?? 0 }
  if (el.type === 'ellipse') return { kind: 'ellipse', center: el.center, hw: el.rx, hh: el.ry, rot: el.rotate ?? 0 }
  if (el.type === 'text') {
    // El texto gira alrededor de su punto de anclaje: su centro también se mueve.
    const b = textBox(el)
    const rot = el.rotate ?? 0
    const center = rotatePoint({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }, el.pos, rot)
    return { kind: 'rect', center, hw: (b.maxX - b.minX) / 2, hh: (b.maxY - b.minY) / 2, rot }
  }
  return null
}

/** Recorrido de un conector dentro de `elements`. null si falta un extremo, está oculto o es el mismo. */
export function connectorGeomOf(el: ConnectorElement, elements: Element[]): ConnectorGeom | null {
  if (el.from === el.to) return null
  const a = elements.find((x) => x.id === el.from)
  const b = elements.find((x) => x.id === el.to)
  if (!a || !b || a.hidden || b.hidden) return null
  const sa = nodeShape(a, el.fromPin)
  const sb = nodeShape(b, el.toPin)
  return sa && sb ? connectorGeom(sa, sb, el.route) : null
}

/** Puntos del recorrido de un conector (las curvas, muestreadas). Sin recorrido: []. */
function connectorPoints(el: ConnectorElement, elements: Element[]): Point[] {
  const g = connectorGeomOf(el, elements)
  if (!g) return []
  return g.kind === 'poly' ? g.pts : sampleBezier(g.pts[0], g.pts[1], g.pts[2], g.pts[3])
}

/** Letra del rótulo de un bloque de código, en pt. */
export const RAW_PT = 8

/** Caja del rótulo de un bloque de código (no lo que dibuja el código, que no se conoce). */
export function rawBox(el: RawElement): Box {
  const em = RAW_PT / PT_PER_CM
  const hw = Math.max(el.label.length * 0.29 * em + em, 1)
  return { minX: el.pos.x - hw, minY: el.pos.y - 1.1 * em, maxX: el.pos.x + hw, maxY: el.pos.y + 1.1 * em }
}

/** Caja del elemento. Los conectores necesitan `elements` (todos los del documento) para hallar sus extremos. */
export function elementBox(el: Element, elements: Element[] = []): Box {
  switch (el.type) {
    case 'rect':
    case 'ellipse':
    case 'text':
    case 'image':
    case 'symbol':
      return rotatedBox(el)
    case 'line':
      return pointsBox(el.points)
    case 'curve':
      return pointsBox(curvePoints(el))
    case 'connector':
      return pointsBox(connectorPoints(el, elements))
    case 'arc':
      return pointsBox(arcOutline(el))
    case 'dot': {
      const r = dotRadius(el)
      return { minX: el.pos.x - r, minY: el.pos.y - r, maxX: el.pos.x + r, maxY: el.pos.y + r }
    }
    case 'grid':
    case 'axis':
    case 'axis3d':
      return gridBox(el)
    case 'func':
      return pointsBox(funcOutline(el))
    case 'raw':
      return rawBox(el)
  }
}

/** Un elemento con relleno o con texto se selecciona por dentro; si no, solo por el borde. */
function isSolid(el: Rotatable): boolean {
  return el.type === 'text' || el.type === 'image' || el.type === 'symbol' || el.style.fill !== null || el.text !== ''
}

/** ¿El punto `p` toca el elemento, con tolerancia `tol` cm? Los conectores necesitan `elements`. */
export function hitTest(el: Element, p: Point, tol: number, elements: Element[] = []): boolean {
  // Un elemento girado se prueba sin girar, con el punto girado al revés.
  if (isRotatable(el) && el.rotate) p = rotatePoint(p, rotationPivot(el), -el.rotate)
  switch (el.type) {
    case 'text':
    case 'image':
    case 'symbol':
      return pointInBox(p, expandBox(localBox(el), tol))
    case 'rect': {
      const b = localBox(el)
      if (!pointInBox(p, expandBox(b, tol))) return false
      if (isSolid(el)) return true
      return !pointInBox(p, expandBox(b, -tol))
    }
    case 'ellipse': {
      const dx = p.x - el.center.x
      const dy = p.y - el.center.y
      if ((dx / (el.rx + tol)) ** 2 + (dy / (el.ry + tol)) ** 2 > 1) return false
      if (isSolid(el)) return true
      const irx = el.rx - tol
      const iry = el.ry - tol
      if (irx <= 0 || iry <= 0) return true
      return (dx / irx) ** 2 + (dy / iry) ** 2 > 1
    }
    case 'line':
      if (distToPolyline(p, el.points, el.closed) <= tol) return true
      return el.style.fill !== null && pointInPolygon(p, el.points)
    case 'curve': {
      const pts = curvePoints(el)
      if (distToPolyline(p, pts, false) <= tol) return true
      return el.style.fill !== null && pointInPolygon(p, pts)
    }
    case 'connector':
      return distToPolyline(p, connectorPoints(el, elements), false) <= tol
    case 'arc': {
      // Un arco relleno se rellena hasta su cuerda (o hasta el centro si es un sector), como en TikZ.
      const pts = arcOutline(el)
      if (distToPolyline(p, pts, el.sector) <= tol) return true
      return el.style.fill !== null && pointInPolygon(p, pts)
    }
    case 'dot':
      return Math.hypot(p.x - el.pos.x, p.y - el.pos.y) <= dotRadius(el) + tol
    case 'grid':
      return distToGrid(p, el) <= tol
    case 'axis':
    case 'axis3d':
      return pointInBox(p, expandBox(gridBox(el), tol))
    case 'raw':
      return pointInBox(p, expandBox(rawBox(el), tol))
    case 'func': {
      const pieces = funcPieces(el)
      if (pieces.length === 0) return pointInBox(p, elementBox(el))
      return pieces.some(
        (pts) => distToPolyline(p, pts, false) <= tol || (el.style.fill !== null && pointInPolygon(p, pts))
      )
    }
  }
}

/** Se puede seleccionar con el ratón: ni oculto ni bloqueado. */
export function isPickable(el: Element): boolean {
  return !el.hidden && !el.locked
}

/** El elemento más alto (último en el array) que toca `p`, o null. */
export function hitTopmost(elements: Element[], p: Point, tol: number): Element | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i]
    if (isPickable(el) && hitTest(el, p, tol, elements)) return el
  }
  return null
}

/** Elementos seleccionables cuya caja cabe entera en `box`, en orden del array. */
export function elementsInBox(elements: Element[], box: Box): Element[] {
  return elements.filter((el) => isPickable(el) && boxContains(box, elementBox(el, elements)))
}

/**
 * Desplaza el elemento (MUTA el objeto: úsalo dentro de una recipe de immer o sobre una copia).
 * Un conector no tiene posición propia: se mueve con sus extremos.
 */
export function translate(el: Element, dx: number, dy: number): void {
  switch (el.type) {
    case 'rect':
    case 'image':
    case 'symbol':
    case 'ellipse':
    case 'arc':
    case 'grid':
    case 'axis':
    case 'axis3d':
      el.center.x = round6(el.center.x + dx)
      el.center.y = round6(el.center.y + dy)
      break
    case 'text':
    case 'dot':
    case 'func':
      el.pos.x = round6(el.pos.x + dx)
      el.pos.y = round6(el.pos.y + dy)
      break
    case 'line':
      el.points = el.points.map((q) => ({ x: round6(q.x + dx), y: round6(q.y + dy) }))
      break
    case 'curve':
      for (const k of ['from', 'c1', 'c2', 'to'] as const) {
        el[k] = { x: round6(el[k].x + dx), y: round6(el[k].y + dy) }
      }
      break
    case 'connector':
      break
    case 'raw':
      el.pos = { x: round6(el.pos.x + dx), y: round6(el.pos.y + dy) }
      el.shift = { x: round6(el.shift.x + dx), y: round6(el.shift.y + dy) }
      break
  }
}
