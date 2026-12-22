import { describe, expect, it } from 'vitest'
import { makeConnector, makeCurve, makeLine } from './defaults'
import {
  bezierPoint,
  distToPolyline,
  distToSegment,
  labelPoint,
  pointInPolygon,
  pointsBox,
  sampleBezier,
  setVertex,
  vertices
} from './pathgeom'

const sq = [
  { x: 0, y: 0 },
  { x: 2, y: 0 },
  { x: 2, y: 2 },
  { x: 0, y: 2 }
]

describe('pathgeom', () => {
  it('constructores', () => {
    const l = makeLine(sq, true)
    expect(l.points).toEqual(sq)
    expect(l.points[0]).not.toBe(sq[0])
    expect(l.closed).toBe(true)
    const c = makeCurve({ x: 0, y: 0 }, { x: 3, y: 0 })
    expect(c.c1).toEqual({ x: 1, y: 0.75 })
    expect(c.c2).toEqual({ x: 2, y: 0.75 })
    const k = makeConnector('a', 'b')
    expect([k.from, k.to, k.route, k.style.arrowEnd]).toEqual(['a', 'b', 'straight', 'to'])
  })

  it('Bézier: extremos, punto medio y muestreo', () => {
    const [a, b, c, d] = [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 0 }
    ]
    expect(bezierPoint(a, b, c, d, 0)).toEqual(a)
    expect(bezierPoint(a, b, c, d, 1)).toEqual(d)
    expect(bezierPoint(a, b, c, d, 0.5)).toEqual({ x: 0.5, y: 0.75 })
    expect(sampleBezier(a, b, c, d, 4)).toHaveLength(5)
  })

  it('distancias', () => {
    expect(distToSegment({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 2, y: 0 })).toBe(1)
    expect(distToSegment({ x: 3, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 })).toBe(1)
    expect(distToSegment({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBeCloseTo(Math.SQRT2)
    expect(distToPolyline({ x: -0.5, y: 1 }, sq, false)).toBeCloseTo(Math.hypot(0.5, 1))
    expect(distToPolyline({ x: -0.5, y: 1 }, sq, true)).toBe(0.5)
    expect(distToPolyline({ x: 0, y: 0 }, [], false)).toBe(Infinity)
  })

  it('polígono y caja', () => {
    expect(pointInPolygon({ x: 1, y: 1 }, sq)).toBe(true)
    expect(pointInPolygon({ x: 3, y: 1 }, sq)).toBe(false)
    expect(pointsBox(sq)).toEqual({ minX: 0, minY: 0, maxX: 2, maxY: 2 })
    expect(pointsBox([])).toEqual({ minX: 0, minY: 0, maxX: 0, maxY: 0 })
  })

  it('vértices y etiqueta', () => {
    const l = makeLine(sq.slice(0, 3))
    setVertex(l, 1, { x: 4, y: 0 })
    setVertex(l, 9, { x: 9, y: 9 })
    expect(vertices(l)).toEqual([sq[0], { x: 4, y: 0 }, sq[2]])
    expect(labelPoint(l)).toEqual({ x: 2, y: 0 })
    const c = makeCurve({ x: 0, y: 0 }, { x: 3, y: 0 })
    setVertex(c, 3, { x: 6, y: 0 })
    expect(vertices(c).map((p) => p.x)).toEqual([0, 1, 2, 6])
  })
})
