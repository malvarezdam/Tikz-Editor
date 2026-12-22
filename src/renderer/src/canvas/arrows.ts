import type { ArrowTip, Point } from '@/model/types'

/** Largo (en la dirección de la línea) y ancho de una punta, en las unidades en que se pidan. */
export interface TipSize {
  length: number
  width: number
}

/**
 * Tamaño en pt de la punta para un grosor de línea `lw` (pt), aproximando las medidas de arrows.meta
 * (p. ej. Stealth y Latex: largo 3pt + 4.5·lw, ancho 0.75·largo).
 */
export function tipSizePt(kind: ArrowTip, lw: number): TipSize {
  switch (kind) {
    case 'none':
      return { length: 0, width: 0 }
    case 'stealth':
    case 'latex': {
      const length = 3 + 4.5 * lw
      return { length, width: 0.75 * length }
    }
    case 'to': {
      const length = 2 + 3 * lw
      return { length, width: 1.4 * length }
    }
    case 'bar':
      return { length: 0, width: 2 + 4 * lw }
    case 'circle': {
      const d = 2.39 + 3.19 * lw
      return { length: d, width: d }
    }
  }
}

/** Número corto para atributos SVG. */
function n(v: number): string {
  return String(Math.round(v * 100) / 100)
}

function pt(p: Point): string {
  return `${n(p.x)} ${n(p.y)}`
}

/**
 * Trazado SVG de la punta con el vértice en `tip`, avanzando en la dirección unitaria `u` (coordenadas de pantalla).
 * `filled`: true = se rellena con el color de la línea; false = solo trazo. `none` devuelve null.
 */
export function tipPath(kind: ArrowTip, tip: Point, u: Point, size: TipSize): { d: string; filled: boolean } | null {
  const { length: L, width: W } = size
  const nx = -u.y
  const ny = u.x
  const back = (k: number): Point => ({ x: tip.x - u.x * L * k, y: tip.y - u.y * L * k })
  const side = (p: Point, s: number): Point => ({ x: p.x + nx * s, y: p.y + ny * s })
  switch (kind) {
    case 'none':
      return null
    case 'stealth':
      return {
        d: `M${pt(tip)} L${pt(side(back(1), W / 2))} L${pt(back(0.75))} L${pt(side(back(1), -W / 2))} Z`,
        filled: true
      }
    case 'latex':
      return { d: `M${pt(tip)} L${pt(side(back(1), W / 2))} L${pt(side(back(1), -W / 2))} Z`, filled: true }
    case 'to':
      return {
        d: `M${pt(side(back(1), W / 2))} Q${pt(back(0.3))} ${pt(tip)} Q${pt(back(0.3))} ${pt(side(back(1), -W / 2))}`,
        filled: false
      }
    case 'bar':
      return { d: `M${pt(side(tip, W / 2))} L${pt(side(tip, -W / 2))}`, filled: false }
    case 'circle': {
      const r = L / 2
      const c = back(0.5)
      const a = { x: c.x + u.x * r, y: c.y + u.y * r }
      const b = { x: c.x - u.x * r, y: c.y - u.y * r }
      return { d: `M${pt(a)} A${n(r)} ${n(r)} 0 1 0 ${pt(b)} A${n(r)} ${n(r)} 0 1 0 ${pt(a)} Z`, filled: true }
    }
  }
}

/** Dirección unitaria de `from` a `to`; si coinciden, (1, 0). */
export function unitDir(from: Point, to: Point): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy)
  return len === 0 ? { x: 1, y: 0 } : { x: dx / len, y: dy / len }
}
