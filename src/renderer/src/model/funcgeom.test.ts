import { describe, expect, it } from 'vitest'
import type { FuncElement } from './types'
import { makeFunc } from './defaults'
import { elementBox, hitTest, translate } from './geom'
import { funcGeom, funcPieces, piecePath } from './funcgeom'
import { geomFields, getGeom, setGeom } from './props'
import { scaleFunc } from '@/canvas/tools/resize'

const func = (over: Partial<FuncElement>): FuncElement => ({ ...makeFunc({ x: 0, y: 0 }), ...over })
const ranges = (over: Partial<FuncElement>): [number, number][] =>
  (funcGeom(func(over))?.pieces ?? []).map((p) => [p.a, p.b])

describe('funcGeom', () => {
  it('función continua: un tramo con los puntos de TikZ', () => {
    const g = funcGeom(func({ samples: 3 }))!
    expect(g.pieces).toHaveLength(1)
    expect(g.pieces[0].pts).toHaveLength(3)
    expect(g.pieces[0].pts[1]).toEqual({ x: 0, y: 0 })
    expect([g.overflow, g.cut]).toEqual([false, false])
  })

  it('solo donde existe: raíz, logaritmo y semicircunferencia', () => {
    expect(ranges({ exprY: 'sqrt(x)', min: '-2', max: '2' })).toEqual([[0, 2]])
    expect(ranges({ exprY: 'ln(x)', min: '-1', max: '3' })).toEqual([[0.001, 3]])
    expect(ranges({ exprY: 'sqrt(4-x^2)', min: '-3', max: '3' })).toEqual([[-2, 2]])
    expect(ranges({ exprY: 'sqrt(x)', min: '-2', max: '-1' })).toEqual([])
  })

  it('asíntotas y saltos: se parte; pendiente fuerte: no', () => {
    expect(ranges({ exprY: '1/x', min: '-5', max: '5', yMin: '-4', yMax: '4' })).toEqual([
      [-5, -0.25],
      [0.25, 5]
    ])
    expect(ranges({ exprY: 'tan(x)', min: '-4', max: '4' })).toHaveLength(3)
    expect(ranges({ exprY: 'floor(x)', min: '0', max: '3' })).toEqual([
      [0, 0.999],
      [1, 1.999],
      [2, 2.999]
    ])
    expect(ranges({ exprY: '100*x', min: '-0.1', max: '0.1' })).toEqual([[-0.1, 0.1]])
    expect(ranges({ exprY: 'abs(x)', min: '-1', max: '1' })).toHaveLength(1)
  })

  it('límites de tamaño y de TeX', () => {
    const g = funcGeom(func({ exprY: 'x^2', min: '0', max: '10' }))!
    expect(g.cut).toBe(true)
    expect(g.pieces[0].b).toBeCloseTo(Math.sqrt(20), 1)
    expect(funcGeom(func({ exprY: 'x^6*exp(-x)', min: '0', max: '12', scaleY: 0.01 }))!.overflow).toBe(true)
    expect(funcGeom(func({ min: '2', max: '1' }))).toBeNull()
    expect(funcGeom(func({ exprY: 'sin(' }))).toBeNull()
  })

  it('paramétrica', () => {
    const c = func({ mode: 'param', exprX: '2*cos(t)', exprY: '2*sin(t)', min: '0', max: '2*pi' })
    const b = elementBox(c)
    expect(b.maxX).toBeCloseTo(2, 2)
    expect(b.minY).toBeCloseTo(-2, 2)
  })
})

describe('función en el documento', () => {
  it('caja, selección, mover y función sin puntos', () => {
    const f = func({ exprY: 'x', min: '0', max: '2', pos: { x: 1, y: 1 } })
    expect(elementBox(f)).toEqual({ minX: 1, minY: 1, maxX: 3, maxY: 3 })
    expect(hitTest(f, { x: 2, y: 2 }, 0.05)).toBe(true)
    expect(hitTest(f, { x: 2, y: 1.2 }, 0.05)).toBe(false)
    translate(f, 1, 0)
    expect(funcPieces(f)[0][0]).toEqual({ x: 2, y: 1 })
    const empty = func({ exprY: 'sqrt(-1-x^2)' })
    expect(hitTest(empty, { x: 0.1, y: 0.1 }, 0.05)).toBe(true)
  })

  it('campos del panel y tiradores de escala', () => {
    const f = func({ exprY: 'x', min: '0', max: '2' })
    expect(geomFields(f)).toEqual(['x', 'y', 'scaleX', 'scaleY', 'samples'])
    setGeom(f, 'samples', 9999)
    setGeom(f, 'scaleX', -1)
    expect([getGeom(f, 'samples'), getGeom(f, 'scaleX')]).toEqual([500, 0.01])
    const start = func({ exprY: 'x', min: '0', max: '2' })
    const el = func({ exprY: 'x', min: '0', max: '2' })
    const box = elementBox(start)
    scaleFunc(el, start, box, 'ne', { x: 4, y: 1 })
    expect([el.scaleX, el.scaleY]).toEqual([2, 0.5])
    scaleFunc(el, start, box, 'sw', { x: -1, y: -1 })
    expect([el.scaleX, el.scaleY]).toEqual([2, 0.5])
  })

  it('trazo suavizado como en TikZ', () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 0 }
    ]
    expect(piecePath(pts, false)).toBe('M0 0 L10 10 L20 0')
    expect(piecePath(pts, true)).toBe('M0 0 C0 0 7.22 10 10 10 C12.78 10 20 0 20 0')
  })
})
