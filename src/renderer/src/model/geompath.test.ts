import { describe, expect, it } from 'vitest'
import { makeConnector, makeCurve, makeLine, makeRect, makeText } from './defaults'
import {
  connectorGeomOf,
  elementBox,
  elementsInBox,
  hitTest,
  hitTopmost,
  isConnectable,
  nodeShape,
  translate
} from './geom'
import { geomFields, setGeom } from './props'

const tri = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 0, y: 3 }
]

describe('geom con líneas, curvas y conectores', () => {
  it('línea: caja, selección por el trazo y por dentro si tiene relleno', () => {
    const l = makeLine(tri)
    expect(elementBox(l)).toEqual({ minX: 0, minY: 0, maxX: 4, maxY: 3 })
    expect(hitTest(l, { x: 2, y: 0.05 }, 0.1)).toBe(true)
    expect(hitTest(l, { x: 1, y: 1 }, 0.1)).toBe(false)
    expect(hitTest(l, { x: 0, y: 1.5 }, 0.1)).toBe(false)
    l.closed = true
    expect(hitTest(l, { x: 0, y: 1.5 }, 0.1)).toBe(true)
    l.style.fill = '#ff0000'
    expect(hitTest(l, { x: 1, y: 1 }, 0.1)).toBe(true)
  })

  it('curva: caja de la curva muestreada y selección', () => {
    const c = makeCurve({ x: 0, y: 0 }, { x: 3, y: 0 })
    const b = elementBox(c)
    expect([b.minX, b.minY, b.maxX]).toEqual([0, 0, 3])
    expect(b.maxY).toBeCloseTo(0.5625, 6)
    expect(hitTest(c, { x: 1.5, y: 0.56 }, 0.05)).toBe(true)
    expect(hitTest(c, { x: 1.5, y: 0.2 }, 0.05)).toBe(false)
  })

  it('translate mueve líneas y curvas, no conectores', () => {
    const l = makeLine(tri)
    translate(l, 1, -1)
    expect(l.points[2]).toEqual({ x: 1, y: 2 })
    const c = makeCurve({ x: 0, y: 0 }, { x: 3, y: 0 })
    translate(c, 0.1, 0.2)
    expect(c.to).toEqual({ x: 3.1, y: 0.2 })
    expect(c.c1).toEqual({ x: 1.1, y: 0.95 })
    const k = makeConnector('a', 'b')
    const before = structuredClone(k)
    translate(k, 5, 5)
    expect(k).toEqual(before)
  })

  it('conector: recorrido, caja y selección con los elementos del documento', () => {
    const a = makeRect({ x: 0, y: 0 }, 2, 1)
    const b = makeRect({ x: 5, y: 0 }, 2, 1)
    const k = makeConnector(a.id, b.id)
    const all = [a, b, k]
    expect(connectorGeomOf(k, all)?.pts).toEqual([
      { x: 1, y: 0 },
      { x: 4, y: 0 }
    ])
    expect(elementBox(k, all)).toEqual({ minX: 1, minY: 0, maxX: 4, maxY: 0 })
    expect(hitTopmost(all, { x: 2.5, y: 0.02 }, 0.1)?.id).toBe(k.id)
    expect(elementsInBox(all, { minX: 0.5, minY: -0.5, maxX: 4.5, maxY: 0.5 }).map((e) => e.id)).toEqual([k.id])
    b.hidden = true
    expect(connectorGeomOf(k, all)).toBeNull()
    expect(connectorGeomOf(makeConnector(a.id, a.id), all)).toBeNull()
    expect(connectorGeomOf(makeConnector(a.id, 'nada'), all)).toBeNull()
  })

  it('nodos conectables y campos del panel', () => {
    const t = makeText({ x: 1, y: 1 }, 'ab')
    expect(isConnectable(t)).toBe(true)
    expect(nodeShape(t)?.center).toEqual({ x: 1, y: 1 })
    const l = makeLine(tri)
    expect(isConnectable(l)).toBe(false)
    expect(nodeShape(l)).toBeNull()
    expect(geomFields(l)).toEqual([])
    setGeom(l, 'x', 3)
    expect(l.points[0]).toEqual({ x: 0, y: 0 })
  })
})
