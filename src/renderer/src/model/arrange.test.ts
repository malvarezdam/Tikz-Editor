import { describe, expect, it } from 'vitest'
import { makeConnector, makeEllipse, makeRect } from './defaults'
import { alignMoves, distributeMoves } from './arrange'

// a: x ∈ [0,2], y ∈ [0,1]; b: x ∈ [3,4], y ∈ [2,4]; c (grupo con d): x ∈ [6,8], y ∈ [-1,1]
const a = makeRect({ x: 1, y: 0.5 }, 2, 1)
const b = makeRect({ x: 3.5, y: 3 }, 1, 2)
const c = { ...makeEllipse({ x: 7, y: 0 }, 1, 1), group: 'g' }
const d = { ...makeRect({ x: 7.5, y: 0 }, 1, 1), group: 'g' }
const k = makeConnector(a.id, b.id)
const els = [a, b, c, d, k]
const all = els.map((e) => e.id)

describe('alinear', () => {
  it('bordes y centros respecto de la caja de todo; el grupo se mueve como un bloque', () => {
    expect(alignMoves(els, all, 'left')).toEqual([
      { ids: [b.id], dx: -3, dy: 0 },
      { ids: [c.id, d.id], dx: -6, dy: 0 }
    ])
    expect(alignMoves(els, all, 'top')).toEqual([
      { ids: [a.id], dx: 0, dy: 3 },
      { ids: [c.id, d.id], dx: 0, dy: 3 }
    ])
    expect(alignMoves(els, all, 'vcenter')).toEqual([
      { ids: [a.id], dx: 0, dy: 1 },
      { ids: [b.id], dx: 0, dy: -1.5 },
      { ids: [c.id, d.id], dx: 0, dy: 1.5 }
    ])
  })

  it('con menos de 2 unidades no hace nada; ignora bloqueados', () => {
    expect(alignMoves(els, [c.id, d.id, k.id], 'left')).toEqual([])
    const locked = { ...b, locked: true }
    expect(alignMoves([a, locked], [a.id, locked.id], 'right')).toEqual([])
  })
})

describe('distribuir', () => {
  it('huecos iguales entre cajas; primera y última quietas', () => {
    // Horizontal: a [0,2], b [3,4], grupo [6,8] → hueco (8 - 0 - 5) / 2 = 1.5 → b a [3.5, 4.5].
    expect(distributeMoves(els, all, 'horizontal')).toEqual([{ ids: [b.id], dx: 0.5, dy: 0 }])
    // Vertical, por centros: grupo [-1,1], a [0,1], b [2,4] → hueco (4 + 1 - 5) / 2 = 0 → a pasa a [1,2].
    expect(distributeMoves(els, all, 'vertical')).toEqual([{ ids: [a.id], dx: 0, dy: 1 }])
    expect(distributeMoves(els, [a.id, b.id], 'horizontal')).toEqual([])
  })
})
