import type { ArcElement, Element, Point } from '@/model/types'
import { makeArc, makeAxis, makeAxis3D, makeEllipse, makeGrid, makeRect } from '@/model/defaults'
import { snapValue } from '../viewport'

export type CreateTool = 'rect' | 'ellipse' | 'grid' | 'axis' | 'axis3d'

/** Grados a los que se redondean los ángulos de un arco con el imán activo. */
export const ARC_SNAP_DEG = 15

/** Por debajo de este desplazamiento (cm) en ambos ejes, el gesto es un clic. */
export const MIN_DRAG_CM = 0.1
/** Lado mínimo (cm) de una figura creada arrastrando. */
export const MIN_SIZE_CM = 0.25

export interface DragBox {
  center: Point
  w: number
  h: number
}

export function isCreateTool(tool: string): tool is CreateTool {
  return tool === 'rect' || tool === 'ellipse' || tool === 'grid' || tool === 'axis' || tool === 'axis3d'
}

export function isClick(a: Point, b: Point): boolean {
  return Math.abs(b.x - a.x) < MIN_DRAG_CM && Math.abs(b.y - a.y) < MIN_DRAG_CM
}

export function boxFromDrag(a: Point, b: Point): DragBox {
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    w: Math.max(Math.abs(b.x - a.x), MIN_SIZE_CM),
    h: Math.max(Math.abs(b.y - a.y), MIN_SIZE_CM)
  }
}

/** Clic → tamaño por defecto centrado en `a` (rect 2×1, elipse rx 1, ry 0.5, rejilla 4×3, ejes 6×4, ejes 3D 7×6). Arrastre → caja a-b. */
export function createFromDrag(tool: CreateTool, a: Point, b: Point): Element {
  if (isClick(a, b)) {
    if (tool === 'grid') return makeGrid(a, 4, 3)
    if (tool === 'axis') return makeAxis(a, 6, 4)
    if (tool === 'axis3d') return makeAxis3D(a, 7, 6)
    return tool === 'rect' ? makeRect(a, 2, 1) : makeEllipse(a, 1, 0.5)
  }
  const box = boxFromDrag(a, b)
  if (tool === 'grid') return makeGrid(box.center, box.w, box.h)
  if (tool === 'axis') return makeAxis(box.center, box.w, box.h)
  if (tool === 'axis3d') return makeAxis3D(box.center, box.w, box.h)
  return tool === 'rect' ? makeRect(box.center, box.w, box.h) : makeEllipse(box.center, box.w / 2, box.h / 2)
}

/**
 * Arco creado arrastrando desde el centro `a` hasta `b`: radio |b − a| y un cuarto de vuelta antihorario que empieza
 * en la dirección de `b`. Con imán (`snap`): radio múltiplo de `gridStep` (como mínimo uno) y ángulo múltiplo de
 * ARC_SNAP_DEG; sin imán: grados enteros. Clic: radio 1, de 0° a 90°.
 */
export function arcFromDrag(a: Point, b: Point, gridStep: number, snap: boolean): ArcElement {
  if (isClick(a, b)) return makeArc(a, 1, 0, 90)
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  const r = snap ? Math.max(snapValue(d, gridStep), gridStep) : Number(d.toFixed(6))
  const deg = snap ? ARC_SNAP_DEG : 1
  // `+ 0` convierte -0 en 0.
  const start = Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI / deg) * deg + 0
  return makeArc(a, r, start, start + 90)
}
