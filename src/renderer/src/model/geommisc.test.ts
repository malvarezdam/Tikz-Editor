import { describe, expect, it } from 'vitest'
import { makeArc, makeDot, makeGrid } from './defaults'
import { elementBox, hitTest, translate } from './geom'
import { geomFields, getGeom, setGeom } from './props'
import { applyBox, isResizable } from '@/canvas/tools/resize'

describe('caja y selección de arcos, puntos y rejillas', () => {
  it('elementBox', () => {
    const a = makeArc({ x: 0, y: 0 }, 2, 0, 90)
    const b = elementBox(a)
    expect([b.minX, b.minY, b.maxX, b.maxY].map((v) => Number(v.toFixed(6)))).toEqual([0, 0, 2, 2])
    const s = elementBox({ ...makeArc({ x: 0, y: 0 }, 1, 45, 135), sector: true })
    expect(s.minY).toBe(0)
    const d = elementBox(makeDot({ x: 1, y: 1 }))
    expect(d.maxX - d.minX).toBeCloseTo(3 / 28.4528, 9)
    expect(elementBox(makeGrid({ x: 1, y: 0 }, 4, 2))).toEqual({ minX: -1, minY: -1, maxX: 3, maxY: 1 })
  })

  it('hitTest de un arco: el trazo siempre; el interior solo con relleno', () => {
    const a = makeArc({ x: 0, y: 0 }, 2, 0, 180)
    expect(hitTest(a, { x: 0, y: 2.05 }, 0.1)).toBe(true)
    expect(hitTest(a, { x: 0, y: 1 }, 0.1)).toBe(false)
    expect(hitTest({ ...a, style: { ...a.style, fill: '#ff0000' } }, { x: 0, y: 1 }, 0.1)).toBe(true)
    const sec = { ...makeArc({ x: 0, y: 0 }, 2, 0, 90), sector: true }
    expect(hitTest(sec, { x: 1, y: 0.02 }, 0.1)).toBe(true)
    expect(hitTest(makeArc({ x: 0, y: 0 }, 2, 0, 90), { x: 1, y: 0.02 }, 0.1)).toBe(false)
  })

  it('hitTest de puntos y rejillas', () => {
    const d = makeDot({ x: 1, y: 1 })
    expect(hitTest(d, { x: 1.1, y: 1 }, 0.1)).toBe(true)
    expect(hitTest(d, { x: 1.3, y: 1 }, 0.1)).toBe(false)
    const g = makeGrid({ x: 0, y: 0 }, 4, 4)
    expect(hitTest(g, { x: 1.05, y: 0.5 }, 0.1)).toBe(true)
    expect(hitTest(g, { x: 0.5, y: 0.5 }, 0.1)).toBe(false)
  })

  it('translate mueve el centro o la posición', () => {
    const a = makeArc({ x: 0, y: 0 }, 1)
    const d = makeDot({ x: 0, y: 0 })
    const g = makeGrid({ x: 0, y: 0 }, 2, 2)
    for (const el of [a, d, g]) translate(el, 1, -0.5)
    expect(a.center).toEqual({ x: 1, y: -0.5 })
    expect(d.pos).toEqual({ x: 1, y: -0.5 })
    expect(g.center).toEqual({ x: 1, y: -0.5 })
  })
})

describe('panel y tiradores de arcos, puntos y rejillas', () => {
  it('campos, límites y redimensionado de la rejilla', () => {
    const a = makeArc({ x: 0, y: 0 }, 1)
    expect(geomFields(a)).toEqual(['x', 'y', 'r', 'start', 'end'])
    setGeom(a, 'r', 0)
    setGeom(a, 'end', 270)
    expect([getGeom(a, 'r'), getGeom(a, 'end'), getGeom(a, 'w')]).toEqual([0.05, 270, 0])
    const d = makeDot({ x: 0, y: 0 })
    expect(geomFields(d)).toEqual(['x', 'y', 'size'])
    setGeom(d, 'size', -1)
    setGeom(d, 'y', 2)
    expect([getGeom(d, 'size'), getGeom(d, 'y')]).toEqual([0.1, 2])
    const g = makeGrid({ x: 0, y: 0 }, 2, 2)
    expect(geomFields(g)).toEqual(['x', 'y', 'w', 'h', 'step'])
    setGeom(g, 'step', 0.5)
    expect(getGeom(g, 'step')).toBe(0.5)
    expect([isResizable(g), isResizable(a), isResizable(d)]).toEqual([true, false, false])
    applyBox(g, { minX: 0, minY: 0, maxX: 4, maxY: 3 })
    expect([g.center, g.w, g.h]).toEqual([{ x: 2, y: 1.5 }, 4, 3])
  })
})
