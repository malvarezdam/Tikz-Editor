import { describe, expect, it } from 'vitest'
import { cellsOf, curveOf, fit3, metaRange, surfaceOf } from '@/math/sample3d'
import { compileExpr } from '@/math/expr'
import { backEdges, cubeCm, dragView, hull, labelEdge, length, limits3, toCm3, viewOf } from './axis3d'
import { mapColor } from './colormap'
import { makeAxis3D, makePlot3 } from './defaults'

const ax = (o = {}) => ({ ...makeAxis3D({ x: 0, y: 0 }, 6, 5), ...o })
const at = (x: number, y: number, z: number) => ({ x, y, z })

describe('proyección', () => {
  it('el cubo llena justo la caja en cualquier vista', () => {
    for (const [az, el] of [
      [25, 30],
      [60, 45],
      [-130, 10],
      [200, -20],
      [45, 35]
    ]) {
      const pts = hull(viewOf(ax({ az, el })))
      expect(Math.min(...pts.map((p) => p.x))).toBeCloseTo(0)
      expect(Math.max(...pts.map((p) => p.x))).toBeCloseTo(6)
      expect(Math.min(...pts.map((p) => p.y))).toBeCloseTo(0)
      expect(Math.max(...pts.map((p) => p.y))).toBeCloseTo(5)
      expect(pts).toHaveLength(6)
    }
  })

  it('la vista normal: x hacia la derecha y abajo, z hacia arriba', () => {
    const v = viewOf(ax())
    expect(cubeCm(v, at(0, 0, 0)).x).toBeCloseTo(0)
    expect(cubeCm(v, at(1, 0, 0)).y).toBeCloseTo(0)
    expect(cubeCm(v, at(1, 1, 1)).x).toBeCloseTo(6)
    expect(v.u.z.x).toBe(0)
    expect(v.front).toEqual({ x: 1, y: 0, z: 1 })
    expect(backEdges(v)).toHaveLength(9)
    // Los números: x abajo delante, y abajo a la derecha, z a la izquierda.
    expect(labelEdge(v, 'x')?.at).toMatchObject({ y: 0, z: 0 })
    expect(labelEdge(v, 'y')?.at).toMatchObject({ x: 1, z: 0 })
    expect(labelEdge(v, 'z')?.at).toMatchObject({ x: 0, y: 0 })
  })

  it('desde arriba es un gráfico plano', () => {
    const el = ax({ az: 0, el: 90 })
    const v = viewOf(el)
    expect(length(v, 'z')).toBe(0)
    expect(labelEdge(v, 'z')).toBeNull()
    const p = toCm3(el, limits3(el)!)(0, 3, 1)
    expect(p.x).toBeCloseTo(3)
    expect(p.y).toBeCloseTo(5)
  })

  it('arrastrar gira a saltos y no pasa de 90° de altura', () => {
    expect(dragView({ az: 25, el: 30 }, -40, 20, 5)).toEqual({ az: 45, el: 40 })
    expect(dragView({ az: -170, el: 80 }, 40, 100, 5)).toEqual({ az: 170, el: 90 })
  })
})

describe('muestreo', () => {
  it('dos variables, y errores que las nombran', () => {
    const r = compileExpr('x^2 + 2y', 'x', 'y')
    expect(r.ok && r.expr.f(3, 1)).toBe(11)
    expect(compileExpr('x + t', 'x', 'y')).toMatchObject({ ok: false, error: expect.stringContaining('x e y') })
    expect(compileExpr('x + y', 'x').ok).toBe(false)
  })

  it('superficie con huecos y caras de atrás adelante', () => {
    const p = { ...makePlot3('surf', 0), exprZ: 'sqrt(1-x)', samples: 7 }
    const el = ax({ zMin: '0', zMax: '3', plots: [p] })
    const s = surfaceOf(p, el)!
    expect([s.holes, s.far]).toEqual([true, false])
    expect(s.z[0].map((v) => v === null)).toEqual([false, false, false, false, false, true, true])
    const cells = cellsOf(s, el)
    expect(cells).toHaveLength(4 * 6)
    // La vista normal mira desde y pequeña: primero, y grande.
    expect(cells[0].pts[0].y).toBeGreaterThan(cells[cells.length - 1].pts[0].y)
    expect(metaRange(el)).toEqual([0, 2])
  })

  it('una curva se parte donde no existe; una tabla no', () => {
    const el = ax()
    const c = {
      ...makePlot3('curve', 0),
      exprX: 't',
      exprY: '0',
      exprZ: 'sqrt(t^2-1)',
      min: '-2',
      max: '2',
      samples: 9
    }
    expect(curveOf(c, el)?.pieces.map((s) => s.length)).toEqual([3, 3])
    const d = { ...makePlot3('data', 0), points: [at(0, 0, 0), at(0, 0, 999), at(1, 1, 1)] }
    expect(curveOf(d, el)).toMatchObject({ pieces: [[at(0, 0, 0), at(1, 1, 1)]], far: ['z'] })
  })

  it('ajustar límites', () => {
    const p = { ...makePlot3('surf', 0), exprZ: 'x^2+y^2' }
    expect(fit3(ax({ plots: [p] }))).toEqual({ zMin: '0', zMax: '18' })
    expect(fit3(ax({ plots: [] }))).toBeNull()
  })

  it('mapa de colores', () => {
    expect([0, 1 / 3, 1].map((t) => mapColor('hot', t))).toEqual(['#0000ff', '#ffff00', '#ff0000'])
    expect(mapColor('blackwhite', 1, 0.8)).toBe('#cccccc')
  })
})
