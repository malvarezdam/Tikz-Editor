import type { Element } from './types'
import { round6, translate } from './geom'
import { fitHeight } from './images'

/**
 * Campos geométricos del panel. w/h son ancho y alto totales (en una elipse, 2·rx y 2·ry).
 * r: radio de arco; start/end: ángulos del arco (°); step: paso de la rejilla; size: radio del punto (pt);
 * rotate: giro de rect, elipse o texto (°, antihorario); scaleX/scaleY/samples: cm por unidad y puntos de una función.
 */
export type GeomField =
  | 'x'
  | 'y'
  | 'w'
  | 'h'
  | 'radius'
  | 'r'
  | 'start'
  | 'end'
  | 'step'
  | 'size'
  | 'rotate'
  | 'scaleX'
  | 'scaleY'
  | 'samples'

/** Lado mínimo (cm) al escribir ancho o alto a mano. También es el mínimo del radio de arco y del paso de rejilla. */
export const MIN_SIDE_CM = 0.05
/** Radio mínimo de un punto, en pt. */
export const MIN_DOT_PT = 0.1
/** Escala mínima y máxima (cm por unidad) y puntos mínimos y máximos por tramo de una función. */
export const FUNC_SCALE: [number, number] = [0.01, 100]
export const FUNC_SAMPLES: [number, number] = [2, 500]

function clamp(v: number, [min, max]: [number, number]): number {
  return Math.min(Math.max(v, min), max)
}

/** Ángulo equivalente en (-180, 180], redondeado con round6. */
export function normalizeDeg(v: number): number {
  const r = round6((((v % 360) + 540) % 360) - 180)
  return r === -180 ? 180 : r
}

/** Campos que tiene cada tipo, en el orden en que se muestran. */
export function geomFields(el: Element): GeomField[] {
  switch (el.type) {
    case 'rect':
      return ['x', 'y', 'w', 'h', 'radius', 'rotate']
    case 'ellipse':
    case 'image':
    case 'symbol':
      return ['x', 'y', 'w', 'h', 'rotate']
    case 'text':
      return ['x', 'y', 'rotate']
    case 'raw':
      return ['x', 'y']
    case 'line':
    case 'curve':
    case 'connector':
      return []
    case 'arc':
      return ['x', 'y', 'r', 'start', 'end']
    case 'dot':
      return ['x', 'y', 'size']
    case 'grid':
      return ['x', 'y', 'w', 'h', 'step']
    case 'axis':
    case 'axis3d':
      return ['x', 'y', 'w', 'h']
    case 'func':
      return ['x', 'y', 'scaleX', 'scaleY', 'samples']
  }
}

/** Valor de un campo. Campo que no tiene el tipo: 0. */
export function getGeom(el: Element, f: GeomField): number {
  if (!geomFields(el).includes(f)) return 0
  if (f === 'rotate') return el.rotate ?? 0
  switch (el.type) {
    case 'func':
      if (f === 'scaleX' || f === 'scaleY' || f === 'samples') return el[f]
      return f === 'x' ? el.pos.x : el.pos.y
    case 'raw':
      return f === 'x' ? el.pos.x : el.pos.y
    case 'text':
    case 'dot':
      if (f === 'x') return el.pos.x
      if (f === 'y') return el.pos.y
      return el.type === 'dot' ? el.size : 0
    case 'line':
    case 'curve':
    case 'connector':
      return 0
  }
  // rect, ellipse, arc, grid: tienen centro.
  if (f === 'x') return el.center.x
  if (f === 'y') return el.center.y
  switch (el.type) {
    case 'rect':
      return f === 'w' ? el.w : f === 'h' ? el.h : el.radius
    case 'ellipse':
      return f === 'w' ? 2 * el.rx : 2 * el.ry
    case 'arc':
      return f === 'r' ? el.r : f === 'start' ? el.start : el.end
    case 'grid':
      return f === 'w' ? el.w : f === 'h' ? el.h : el.step
    case 'axis':
    case 'axis3d':
    case 'image':
    case 'symbol':
      return f === 'w' ? el.w : el.h
  }
}

/**
 * Asigna un campo (MUTA el elemento: úsalo dentro de una recipe de immer).
 * Valor no finito o campo que el tipo no tiene: no hace nada.
 * w/h, r y step se limitan a ≥ MIN_SIDE_CM; size a ≥ MIN_DOT_PT; radius a [0, min(w,h)/2]. Todo pasa por round6.
 */
export function setGeom(el: Element, f: GeomField, v: number): void {
  if (!Number.isFinite(v) || !geomFields(el).includes(f)) return
  if (el.type === 'line' || el.type === 'curve' || el.type === 'connector') return
  if (el.type === 'raw') {
    translate(el, f === 'x' ? v - el.pos.x : 0, f === 'y' ? v - el.pos.y : 0)
    return
  }
  if (f === 'rotate') {
    // 0 se guarda quitando la propiedad.
    const r = normalizeDeg(v)
    if (r === 0) delete el.rotate
    else el.rotate = r
    return
  }
  if (el.type === 'func') {
    if (f === 'x' || f === 'y') el.pos[f] = round6(v)
    else if (f === 'samples') el.samples = Math.round(clamp(v, FUNC_SAMPLES))
    else if (f === 'scaleX' || f === 'scaleY') el[f] = round6(clamp(v, FUNC_SCALE))
    return
  }
  const side = Math.max(v, MIN_SIDE_CM)
  if (el.type === 'text' || el.type === 'dot') {
    if (f === 'x') el.pos.x = round6(v)
    else if (f === 'y') el.pos.y = round6(v)
    else if (el.type === 'dot') el.size = round6(Math.max(v, MIN_DOT_PT))
    return
  }
  if (f === 'x') {
    el.center.x = round6(v)
  } else if (f === 'y') {
    el.center.y = round6(v)
  } else if (el.type === 'ellipse') {
    if (f === 'w') el.rx = round6(side / 2)
    else el.ry = round6(side / 2)
  } else if (el.type === 'arc') {
    if (f === 'r') el.r = round6(side)
    else if (f === 'start') el.start = round6(v)
    else el.end = round6(v)
  } else if (el.type === 'image') {
    // Con la proporción fija, el otro lado se adapta.
    const k = el.w / el.h
    if (f === 'w') {
      el.w = round6(side)
      if (el.keep) el.h = round6(side / k)
    } else {
      el.h = round6(side)
      if (el.keep) el.w = round6(side * k)
    }
    fitHeight(el)
  } else if (el.type === 'axis' || el.type === 'axis3d' || el.type === 'symbol') {
    if (f === 'w' || f === 'h') el[f] = round6(side)
  } else if (el.type === 'grid') {
    if (f === 'w') el.w = round6(side)
    else if (f === 'h') el.h = round6(side)
    else el.step = round6(side)
  } else {
    if (f === 'w') el.w = round6(side)
    else if (f === 'h') el.h = round6(side)
    else el.radius = round6(Math.max(v, 0))
    const maxR = Math.min(el.w, el.h) / 2
    if (el.radius > maxR) el.radius = round6(maxR)
  }
}

/** Número para mostrar: máx. 3 decimales, sin ceros sobrantes ni "-0". */
export function fmtNum(v: number): string {
  const r = Number(v.toFixed(3))
  return String(r === 0 ? 0 : r)
}

/** Lee un número escrito por el usuario; acepta coma decimal. Vacío o inválido: null. */
export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (t === '') return null
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}
