// Un símbolo puesto en el dibujo: su tamaño, sus terminales y su etiqueta. Geometría pura.
import type { LabelSide, Point, SymbolElement, TextAnchor } from '@/model/types'
import { rotatePoint } from '@/model/pathgeom'
import { SYMBOLS, type SymbolDef } from './library'

/** Separación (cm) entre el símbolo y su etiqueta: la de un nodo de TikZ con letra normal. */
export const LABEL_GAP_CM = 0.117

export function symbolDef(el: SymbolElement): SymbolDef {
  return SYMBOLS.get(el.symbol)!
}

/** Punto de la definición → punto del dibujo: se estira, se refleja y luego gira. */
export function symbolPoint(el: SymbolElement, p: Point): Point {
  const d = symbolDef(el)
  const x = (p.x * el.w) / d.w
  const q = { x: el.center.x + (el.flip ? -x : x), y: el.center.y + (p.y * el.h) / d.h }
  return rotatePoint(q, el.center, el.rotate ?? 0)
}

/** Posición de un terminal; sin nombre (o si no existe), la del principal. */
export function pinPoint(el: SymbolElement, pin?: string): Point {
  const { pins } = symbolDef(el)
  const [x, y] = pins[pin ?? ''] ?? Object.values(pins)[0]
  return symbolPoint(el, { x, y })
}

export function pinName(el: SymbolElement, pin?: string): string {
  const { pins } = symbolDef(el)
  return pin !== undefined && pin in pins ? pin : Object.keys(pins)[0]
}

/** Terminal más cercano a `p` y su distancia (cm). */
export function nearestPin(el: SymbolElement, p: Point): { pin: string; at: Point; dist: number } {
  const all = Object.keys(symbolDef(el).pins).map((pin) => {
    const at = pinPoint(el, pin)
    return { pin, at, dist: Math.hypot(at.x - p.x, at.y - p.y) }
  })
  return all.reduce((a, b) => (b.dist < a.dist ? b : a))
}

const SIDES: Record<LabelSide, Point> = {
  n: { x: 0, y: 1 },
  s: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  w: { x: -1, y: 0 },
  c: { x: 0, y: 0 }
}

/** Dónde va la etiqueta: el lado gira con el símbolo, las letras no. `out` es la opción de TikZ (`above`…). */
export function labelSpot(el: SymbolElement): { at: Point; anchor: TextAnchor; out: string } {
  const s = SIDES[el.side]
  const at = rotatePoint(
    { x: el.center.x + (s.x * el.w) / 2, y: el.center.y + (s.y * el.h) / 2 },
    el.center,
    el.rotate ?? 0
  )
  return { at, ...anchorToward(at.x - el.center.x, at.y - el.center.y) }
}

/** Ancla y opción de TikZ de un texto que se aleja en la dirección (dx, dy). */
export function anchorToward(dx: number, dy: number): { anchor: TextAnchor; out: string } {
  const d = Math.hypot(dx, dy)
  const sign = (v: number): number => (d === 0 || Math.abs(v / d) < 0.38 ? 0 : Math.sign(v))
  const [x, y] = [sign(dx), sign(dy)]
  if (x === 0 && y === 0) return { anchor: 'center', out: '' }
  const join = (...w: string[]): string => w.filter(Boolean).join(' ')
  return {
    anchor: join(['north', '', 'south'][y + 1], ['east', '', 'west'][x + 1]) as TextAnchor,
    out: join(['below', '', 'above'][y + 1], ['left', '', 'right'][x + 1])
  }
}
