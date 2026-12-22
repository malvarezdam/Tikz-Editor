import { describe, expect, it } from 'vitest'
import { makeArc, makeDot, makeGrid } from './defaults'
import { arcOutline, arcPoints, arcVertices, distToGrid, dotRadius, gridLines, polar, setArcVertex } from './miscgeom'

const close = (p: { x: number; y: number }, x: number, y: number): void => {
  expect(p.x).toBeCloseTo(x, 9)
  expect(p.y).toBeCloseTo(y, 9)
}

describe('constructores de arco, punto y rejilla', () => {
  it('usan los valores por defecto', () => {
    const a = makeArc({ x: 1, y: 2 }, -2)
    expect(a).toMatchObject({ type: 'arc', center: { x: 1, y: 2 }, r: 2, start: 0, end: 90, sector: false })
    const d = makeDot({ x: 0, y: 0 })
    expect(d).toMatchObject({ type: 'dot', size: 1.5, text: '' })
    expect(d.style.stroke).toBeNull()
    expect(d.style.fill).toBe('#000000')
    const g = makeGrid({ x: 0, y: 0 }, 4, -3)
    expect(g).toMatchObject({ type: 'grid', w: 4, h: 3, step: 1 })
    expect(g.style).toMatchObject({ stroke: '#bfbfbf', lineWidth: 0.2 })
    expect(dotRadius(d)).toBeCloseTo(1.5 / 28.4528, 9)
  })
})

describe('arcos', () => {
  it('polar y puntos del arco', () => {
    close(polar({ x: 1, y: 1 }, 2, 90), 1, 3)
    const a = makeArc({ x: 0, y: 0 }, 1, 0, 180)
    const pts = arcPoints(a, 4)
    expect(pts).toHaveLength(5)
    close(pts[0], 1, 0)
    close(pts[2], 0, 1)
    close(pts[4], -1, 0)
    const [s, e] = arcVertices(a)
    close(s, 1, 0)
    close(e, -1, 0)
    expect(arcOutline(a)).toHaveLength(49)
    expect(arcOutline({ ...a, sector: true })[0]).toEqual({ x: 0, y: 0 })
  })

  it('setArcVertex cambia solo el ángulo y deja el arco antihorario', () => {
    const a = makeArc({ x: 0, y: 0 }, 1, 0, 90)
    setArcVertex(a, 1, { x: 0, y: -3 })
    expect([a.start, a.end, a.r]).toEqual([0, 270, 1])
    setArcVertex(a, 0, { x: 1, y: 1 })
    expect([a.start, a.end]).toEqual([45, 270])
    setArcVertex(a, 0, { x: 0, y: -1 })
    expect([a.start, a.end]).toEqual([-90, 270])
    setArcVertex(a, 1, { x: 0, y: -2 })
    expect([a.start, a.end]).toEqual([-90, 270])
    setArcVertex(a, 1, { x: 1, y: 0.5 }, 15)
    expect([a.start, a.end]).toEqual([-90, 30])
    setArcVertex(a, 0, { x: 0, y: 0 })
    setArcVertex(a, 5, { x: 1, y: 0 })
    expect([a.start, a.end]).toEqual([-90, 30])
  })
})

describe('rejillas', () => {
  it('líneas en los múltiplos del paso, contados desde el origen', () => {
    const g = makeGrid({ x: 0.25, y: 0 }, 2.5, 1)
    expect(gridLines(g)).toEqual({ xs: [-1, 0, 1], ys: [0] })
    g.step = 0.5
    expect(gridLines(g)).toEqual({ xs: [-1, -0.5, 0, 0.5, 1, 1.5], ys: [-0.5, 0, 0.5] })
    g.step = 0.001
    expect(gridLines(g).xs).toEqual([])
  })

  it('distToGrid mide a la línea más cercana dentro de la caja', () => {
    const g = makeGrid({ x: 0, y: 0 }, 4, 4)
    expect(distToGrid({ x: 0.4, y: 0.5 }, g)).toBeCloseTo(0.4, 9)
    expect(distToGrid({ x: 1.1, y: 1.95 }, g)).toBeCloseTo(0.05, 9)
    expect(distToGrid({ x: 3, y: 0 }, g)).toBe(Infinity)
  })
})
