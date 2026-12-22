import { describe, expect, it } from 'vitest'
import { makeEllipse, makeRect, makeText } from './defaults'
import { elementBox, hitTest, nodeShape } from './geom'
import { borderPoint } from './anchors'
import { rotatePoint } from './pathgeom'
import { getGeom, normalizeDeg, setGeom } from './props'

const r6 = (v: number): number => Number(v.toFixed(6)) + 0
const box6 = (b: { minX: number; minY: number; maxX: number; maxY: number }): number[] =>
  [b.minX, b.minY, b.maxX, b.maxY].map(r6)

describe('rotación', () => {
  it('rotatePoint y normalizeDeg', () => {
    const p = rotatePoint({ x: 2, y: 1 }, { x: 1, y: 1 }, 90)
    expect([r6(p.x), r6(p.y)]).toEqual([1, 2])
    expect([normalizeDeg(370), normalizeDeg(-190), normalizeDeg(180), normalizeDeg(-180), normalizeDeg(45.5)]).toEqual([
      10, 170, 180, 180, 45.5
    ])
  })

  it('campo rotate: se normaliza y 0 quita la propiedad', () => {
    const r = makeRect({ x: 0, y: 0 }, 2, 1)
    setGeom(r, 'rotate', 450)
    expect([r.rotate, getGeom(r, 'rotate')]).toEqual([90, 90])
    setGeom(r, 'rotate', 360)
    expect('rotate' in r).toBe(false)
    expect(getGeom(r, 'rotate')).toBe(0)
  })

  it('caja girada: rect, elipse y texto (gira alrededor de su anclaje)', () => {
    expect(box6(elementBox({ ...makeRect({ x: 0, y: 0 }, 4, 2), rotate: 90 }))).toEqual([-1, -2, 1, 2])
    const e = elementBox({ ...makeEllipse({ x: 0, y: 0 }, 2, 1), rotate: 45 })
    expect(r6(e.maxX)).toBe(r6(Math.sqrt(2.5)))
    const t = { ...makeText({ x: 0, y: 0 }, 'ab'), anchor: 'west' as const, rotate: 90 }
    const b = elementBox(t)
    expect([r6(b.minY), r6(b.maxX - b.minX) > 0]).toEqual([0, true])
  })

  it('selección y borde de conector de un rect girado', () => {
    const r = { ...makeRect({ x: 0, y: 0 }, 4, 2), rotate: 90 }
    expect(hitTest(r, { x: 0, y: 1.98 }, 0.05)).toBe(true)
    expect(hitTest(r, { x: 1.98, y: 0 }, 0.05)).toBe(false)
    const s = nodeShape(r)!
    const p = borderPoint(s, { x: 0, y: 10 })
    expect([r6(p.x), r6(p.y)]).toEqual([0, 2])
    const q = borderPoint(s, { x: 10, y: 0 })
    expect([r6(q.x), r6(q.y)]).toEqual([1, 0])
  })
})
