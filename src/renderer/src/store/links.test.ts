import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDoc, makeConnector, makeRect } from '@/model/defaults'
import type { ConnectorElement } from '@/model/types'
import { cloneElements, useDoc } from './doc'

const a = makeRect({ x: 0, y: 0 }, 2, 1)
const b = makeRect({ x: 5, y: 0 }, 2, 1)
const c = makeRect({ x: 0, y: 4 }, 2, 1)
const ab = makeConnector(a.id, b.id)
const bc = makeConnector(b.id, c.id)

describe('conectores en el documento', () => {
  beforeEach(() => {
    useDoc.getState().setDoc({ ...emptyDoc(), elements: structuredClone([a, b, c, ab, bc]) })
  })

  it('borrar un nodo borra sus conectores', () => {
    useDoc.getState().removeElements([a.id])
    expect(useDoc.getState().doc.elements.map((e) => e.id)).toEqual([b.id, c.id, bc.id])
    useDoc.getState().removeElements([bc.id])
    expect(useDoc.getState().doc.elements.map((e) => e.id)).toEqual([b.id, c.id])
  })

  it('copiar: el conector apunta a las copias; sin sus dos extremos no se copia', () => {
    const copies = cloneElements([a, b, ab, bc], 1, 0)
    expect(copies).toHaveLength(3)
    const [ca, cb, k] = copies as [typeof a, typeof b, ConnectorElement]
    expect([k.from, k.to]).toEqual([ca.id, cb.id])
    expect(ca.center).toEqual({ x: 1, y: 0 })
    expect(ab.from).toBe(a.id)
  })

  it('duplicar mantiene el enlace entre las copias', () => {
    const ids = useDoc.getState().duplicateElements([a.id, b.id, ab.id], 0.5, -0.5)
    const els = useDoc.getState().doc.elements
    const k = els.find((e) => e.id === ids[2]) as ConnectorElement
    expect([k.from, k.to]).toEqual([ids[0], ids[1]])
  })
})
