import type { Element, FuncElement, Point } from '@/model/types'
import { round6, type Box } from '@/model/geom'
import { fitHeight } from '@/model/images'
import { setGeom } from '@/model/props'

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

/** Lado mínimo (cm) al redimensionar. */
export const MIN_RESIZE_CM = 0.25

export const HANDLE_CURSOR: Record<Handle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize'
}

/** Tiradores de un elemento: con la proporción fija, solo las esquinas. */
export function handlesOf(el: Element): Handle[] {
  return el.type === 'image' && el.keep ? ['nw', 'ne', 'se', 'sw'] : HANDLES
}

/** ¿Se mantiene la proporción con este tirador? En un símbolo, desde las esquinas; por los lados se estira. */
export function keepsRatio(el: Element, h: Handle): boolean {
  return (el.type === 'image' && el.keep) || (el.type === 'symbol' && h.length === 2)
}

export function isHandle(v: string | undefined): v is Handle {
  return v !== undefined && (HANDLES as string[]).includes(v)
}

export function isResizable(el: Element): boolean {
  return (
    el.type === 'rect' ||
    el.type === 'ellipse' ||
    el.type === 'grid' ||
    el.type === 'axis' ||
    el.type === 'axis3d' ||
    el.type === 'image' ||
    el.type === 'symbol' ||
    el.type === 'func'
  )
}

/** Posición (cm) del tirador sobre la caja. 'n' es el borde superior (maxY). */
export function handlePoint(b: Box, h: Handle): Point {
  const x = h.includes('w') ? b.minX : h.includes('e') ? b.maxX : (b.minX + b.maxX) / 2
  const y = h.includes('n') ? b.maxY : h.includes('s') ? b.minY : (b.minY + b.maxY) / 2
  return { x, y }
}

/** Caja nueva al llevar el tirador `h` a `p`: el lado opuesto queda fijo y nunca baja de `min`. */
export function resizeBox(b: Box, h: Handle, p: Point, min = MIN_RESIZE_CM): Box {
  let { minX, minY, maxX, maxY } = b
  if (h.includes('w')) minX = Math.min(p.x, maxX - min)
  if (h.includes('e')) maxX = Math.max(p.x, minX + min)
  if (h.includes('n')) maxY = Math.max(p.y, minY + min)
  if (h.includes('s')) minY = Math.min(p.y, maxY - min)
  return { minX, minY, maxX, maxY }
}

/** Como `resizeBox` desde una esquina, pero sin cambiar la proporción: manda el lado que más crece. */
export function resizeKeep(b: Box, h: Handle, p: Point, min = MIN_RESIZE_CM): Box {
  const [w0, h0] = [b.maxX - b.minX, b.maxY - b.minY]
  const r = resizeBox(b, h, p, 0)
  const k = Math.max((r.maxX - r.minX) / w0, (r.maxY - r.minY) / h0, min / Math.min(w0, h0))
  const [w, t] = [w0 * k, h0 * k]
  const minX = h.includes('w') ? b.maxX - w : b.minX
  const minY = h.includes('s') ? b.maxY - t : b.minY
  return { minX, minY, maxX: minX + w, maxY: minY + t }
}

/**
 * Escala una función llevando el tirador `h` de su caja a `p` (MUTA `el`). Su origen no se mueve: el lado arrastrado
 * marca la nueva escala de ese eje (2 decimales). `start` y `box` son la función y su caja al empezar el gesto.
 * Un lado que pasa por el origen, o llevarlo al otro lado del origen, no cambia nada.
 */
export function scaleFunc(el: Element, start: FuncElement, box: Box, h: Handle, p: Point): void {
  const side = h.includes('e') ? box.maxX : h.includes('w') ? box.minX : null
  const top = h.includes('n') ? box.maxY : h.includes('s') ? box.minY : null
  const ratio = (edge: number, to: number, o: number): number => (Math.abs(edge - o) < 0.05 ? 0 : (to - o) / (edge - o))
  const kx = side === null ? 0 : ratio(side, p.x, start.pos.x)
  const ky = top === null ? 0 : ratio(top, p.y, start.pos.y)
  if (kx > 0) setGeom(el, 'scaleX', Number((start.scaleX * kx).toFixed(2)))
  if (ky > 0) setGeom(el, 'scaleY', Number((start.scaleY * ky).toFixed(2)))
}

/** Ajusta un rect, una elipse, una rejilla o unos ejes a la caja (MUTA: úsalo dentro de una recipe). Otros tipos: no hace nada. */
export function applyBox(el: Element, b: Box): void {
  const center = { x: round6((b.minX + b.maxX) / 2), y: round6((b.minY + b.maxY) / 2) }
  const w = round6(b.maxX - b.minX)
  const h = round6(b.maxY - b.minY)
  if (el.type === 'rect' || el.type === 'grid' || el.type === 'axis' || el.type === 'axis3d' || el.type === 'symbol') {
    el.center = center
    el.w = w
    el.h = h
  } else if (el.type === 'image') {
    Object.assign(el, { center, w, h })
    fitHeight(el)
  } else if (el.type === 'ellipse') {
    el.center = center
    el.rx = w / 2
    el.ry = h / 2
  }
}
