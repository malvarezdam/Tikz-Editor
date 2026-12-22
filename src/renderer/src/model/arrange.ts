// Alinear y distribuir. Lógica pura: devuelve cuánto mover cada unidad (un grupo o un elemento suelto).
import type { Element, Id } from './types'
import { elementBox, round6, unionBox, type Box } from './geom'
import { selectionUnits } from './groups'

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'
export type DistributeMode = 'horizontal' | 'vertical'

/** Desplazamiento de una unidad: todos sus `ids` se mueven (dx, dy). */
export interface UnitMove {
  ids: Id[]
  dx: number
  dy: number
}

interface Unit {
  ids: Id[]
  box: Box
}

/** Unidades de la selección con su caja (ver selectionUnits: sin conectores, bloqueados ni ocultos). */
function units(elements: Element[], ids: Id[]): Unit[] {
  return selectionUnits(elements, ids).map((u) => ({
    ids: u.map((e) => e.id),
    box: unionBox(u.map((e) => elementBox(e, elements)))!
  }))
}

/** Solo los movimientos que no son nulos, redondeados con round6. */
function nonZero(moves: UnitMove[]): UnitMove[] {
  return moves.map((m) => ({ ids: m.ids, dx: round6(m.dx), dy: round6(m.dy) })).filter((m) => m.dx !== 0 || m.dy !== 0)
}

/**
 * Alinea las unidades seleccionadas respecto de la caja que las contiene a todas (como PowerPoint):
 * left/right/top/bottom llevan ese borde de cada unidad al de la caja; hcenter/vcenter, su centro.
 * Menos de 2 unidades: [].
 */
export function alignMoves(elements: Element[], ids: Id[], mode: AlignMode): UnitMove[] {
  const us = units(elements, ids)
  if (us.length < 2) return []
  const ref = unionBox(us.map((u) => u.box))!
  const cx = (b: Box): number => (b.minX + b.maxX) / 2
  const cy = (b: Box): number => (b.minY + b.maxY) / 2
  return nonZero(
    us.map(({ ids: uid, box: b }) => {
      switch (mode) {
        case 'left':
          return { ids: uid, dx: ref.minX - b.minX, dy: 0 }
        case 'hcenter':
          return { ids: uid, dx: cx(ref) - cx(b), dy: 0 }
        case 'right':
          return { ids: uid, dx: ref.maxX - b.maxX, dy: 0 }
        case 'top':
          return { ids: uid, dx: 0, dy: ref.maxY - b.maxY }
        case 'vcenter':
          return { ids: uid, dx: 0, dy: cy(ref) - cy(b) }
        case 'bottom':
          return { ids: uid, dx: 0, dy: ref.minY - b.minY }
      }
    })
  )
}

/**
 * Distribuye las unidades con el mismo hueco entre ellas: ordenadas por su centro, la primera y la última no se
 * mueven y las del medio se colocan de modo que los espacios libres entre cajas vecinas sean iguales.
 * Menos de 3 unidades: [].
 */
export function distributeMoves(elements: Element[], ids: Id[], mode: DistributeMode): UnitMove[] {
  const us = units(elements, ids)
  if (us.length < 3) return []
  const h = mode === 'horizontal'
  const lo = (b: Box): number => (h ? b.minX : b.minY)
  const hi = (b: Box): number => (h ? b.maxX : b.maxY)
  const sorted = [...us].sort((a, b) => lo(a.box) + hi(a.box) - (lo(b.box) + hi(b.box)))
  const first = sorted[0].box
  const last = sorted[sorted.length - 1].box
  const sizes = sorted.reduce((s, u) => s + hi(u.box) - lo(u.box), 0)
  const gap = (hi(last) - lo(first) - sizes) / (sorted.length - 1)
  const moves: UnitMove[] = []
  let pos = hi(first) + gap
  for (const u of sorted.slice(1, -1)) {
    const d = pos - lo(u.box)
    moves.push({ ids: u.ids, dx: h ? d : 0, dy: h ? 0 : d })
    pos += hi(u.box) - lo(u.box) + gap
  }
  return nonZero(moves)
}
