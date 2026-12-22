import type { Point } from '@/model/types'

export const PX_PER_CM = 40
export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 8
/** 1 cm = 28.4528 pt */
export const PT_PER_CM = 28.4528

export interface Viewport {
  panX: number
  panY: number
  zoom: number
}

export function toScreen(p: Point, v: Viewport): Point {
  return { x: v.panX + p.x * PX_PER_CM * v.zoom, y: v.panY - p.y * PX_PER_CM * v.zoom }
}

export function toModel(s: Point, v: Viewport): Point {
  return { x: (s.x - v.panX) / (PX_PER_CM * v.zoom), y: (v.panY - s.y) / (PX_PER_CM * v.zoom) }
}

export function cmToPx(cm: number, zoom: number): number {
  return cm * PX_PER_CM * zoom
}

export function ptToPx(pt: number, zoom: number): number {
  return (pt / PT_PER_CM) * PX_PER_CM * zoom
}

/** Zoom manteniendo fijo el punto de pantalla (sx, sy). */
export function zoomAt(v: Viewport, sx: number, sy: number, factor: number): Viewport {
  const m = toModel({ x: sx, y: sy }, v)
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * factor))
  return { zoom, panX: sx - m.x * PX_PER_CM * zoom, panY: sy + m.y * PX_PER_CM * zoom }
}

/** Redondea al múltiplo de `step` más cercano. Nunca devuelve -0. */
export function snapValue(value: number, step: number): number {
  return Number((Math.round(value / step) * step).toFixed(6))
}

export function snapPoint(p: Point, step: number, enabled: boolean): Point {
  if (!enabled) return { x: p.x, y: p.y }
  return { x: snapValue(p.x, step), y: snapValue(p.y, step) }
}

/** Desplazamiento de `start` a `p`, redondeado a múltiplos de `step` si `enabled`. */
export function snappedDelta(start: Point, p: Point, step: number, enabled: boolean): Point {
  return snapPoint({ x: p.x - start.x, y: p.y - start.y }, step, enabled)
}
