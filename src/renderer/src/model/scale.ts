import type { Element, Point } from './types'
import { round6 } from './geom'

/** Copia del elemento con posiciones y medidas multiplicadas por `k`. Letras, grosores y puntos no cambian. */
export function scaled<T extends Element>(src: T, k: number): T {
  const m = (v: number): number => round6(v * k)
  const p = (q: Point): Point => ({ x: m(q.x), y: m(q.y) })
  const el: Element = { ...src }
  switch (el.type) {
    case 'rect':
      Object.assign(el, { center: p(el.center), w: m(el.w), h: m(el.h), radius: m(el.radius) })
      break
    case 'ellipse':
      Object.assign(el, { center: p(el.center), rx: m(el.rx), ry: m(el.ry) })
      break
    case 'image':
    case 'symbol':
    case 'axis3d':
      Object.assign(el, { center: p(el.center), w: m(el.w), h: m(el.h) })
      break
    case 'axis':
      Object.assign(el, { center: p(el.center), w: m(el.w), h: m(el.h), barWidth: m(el.barWidth) })
      break
    case 'grid':
      Object.assign(el, { center: p(el.center), w: m(el.w), h: m(el.h), step: m(el.step) })
      break
    case 'arc':
      Object.assign(el, { center: p(el.center), r: m(el.r) })
      break
    case 'text':
    case 'dot':
      el.pos = p(el.pos)
      break
    case 'func':
      Object.assign(el, { pos: p(el.pos), scaleX: m(el.scaleX), scaleY: m(el.scaleY) })
      break
    case 'line':
      el.points = el.points.map(p)
      break
    case 'curve':
      Object.assign(el, { from: p(el.from), c1: p(el.c1), c2: p(el.c2), to: p(el.to) })
      break
    case 'raw':
      Object.assign(el, { pos: p(el.pos), shift: p(el.shift) })
      break
    case 'connector':
      break
  }
  return el as T
}
