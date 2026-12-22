import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDoc, makeRect } from '@/model/defaults'
import { clickGroupSelection } from '@/canvas/tools/select'
import { cloneElements, useDoc } from './doc'

const a = makeRect({ x: 0, y: 0 }, 1, 1)
const b = makeRect({ x: 2, y: 0 }, 1, 1)
const c = makeRect({ x: 4, y: 0 }, 1, 1)
const els = () => useDoc.getState().doc.elements

describe('agrupar en el documento', () => {
  beforeEach(() => {
    useDoc.getState().setDoc({ ...emptyDoc(), elements: structuredClone([a, b, c]) })
  })

  it('agrupar y desagrupar', () => {
    useDoc.getState().groupElements([a.id])
    expect(els().every((e) => e.group === undefined)).toBe(true)
    useDoc.getState().groupElements([a.id, c.id])
    const g = els()[0].group
    expect(g).toMatch(/^g/)
    expect(els().map((e) => e.group)).toEqual([g, undefined, g])
    useDoc.getState().ungroupElements([a.id, b.id])
    expect(els().map((e) => e.group)).toEqual([undefined, undefined, g])
  })

  it('copiar crea un grupo nuevo para las copias', () => {
    useDoc.getState().groupElements([a.id, b.id])
    const [ga, gb] = els()
    const [ca, cb] = cloneElements([ga, gb, els()[2]], 1, 0)
    expect(ca.group).toBe(cb.group)
    expect(ca.group).toMatch(/^g/)
    expect(ca.group).not.toBe(ga.group)
  })
})

describe('clickGroupSelection', () => {
  it('el grupo entra y sale entero', () => {
    expect(clickGroupSelection(['x'], ['a', 'b'], false)).toEqual(['a', 'b'])
    expect(clickGroupSelection(['a', 'b', 'x'], ['a', 'b'], false)).toEqual(['a', 'b', 'x'])
    expect(clickGroupSelection(['x', 'a'], ['a', 'b'], true)).toEqual(['x', 'a', 'b'])
    expect(clickGroupSelection(['x', 'a', 'b'], ['a', 'b'], true)).toEqual(['x'])
    expect(clickGroupSelection(['x'], [], true)).toEqual(['x'])
    expect(clickGroupSelection(['x'], [], false)).toEqual([])
  })
})
