import { describe, expect, it } from 'vitest'
import { borderAt, borderPoint, connectorGeom, type NodeShape } from './anchors'

const box = (x: number, y: number, hw = 1, hh = 0.5): NodeShape => ({ kind: 'rect', center: { x, y }, hw, hh })
const ell = (x: number, y: number, hw = 1, hh = 0.5): NodeShape => ({ kind: 'ellipse', center: { x, y }, hw, hh })

const close = (p: { x: number; y: number }, x: number, y: number): void => {
  expect(p.x).toBeCloseTo(x, 6)
  expect(p.y).toBeCloseTo(y, 6)
}

describe('anchors', () => {
  it('borderPoint en rectángulo y elipse', () => {
    close(borderPoint(box(0, 0), { x: 5, y: 0 }), 1, 0)
    close(borderPoint(box(0, 0), { x: 0, y: -5 }), 0, -0.5)
    close(borderPoint(box(0, 0), { x: 2, y: 2 }), 0.5, 0.5)
    close(borderPoint(ell(0, 0), { x: 0, y: 3 }), 0, 0.5)
    close(borderPoint(ell(0, 0, 1, 1), { x: 1, y: 1 }), Math.SQRT1_2, Math.SQRT1_2)
    close(borderPoint(box(2, 3), { x: 2, y: 3 }), 2, 3)
    close(borderAt(box(0, 0), 90), 0, 0.5)
  })

  it('recto: de borde a borde, etiqueta en el medio', () => {
    const g = connectorGeom(box(0, 0), box(4, 0), 'straight')
    expect(g.kind).toBe('poly')
    close(g.pts[0], 1, 0)
    close(g.pts[1], 3, 0)
    close(g.label, 2, 0)
  })

  it('-| y |- pasan por el codo; alineados → recto', () => {
    const hv = connectorGeom(box(0, 0), box(4, 3), 'hv')
    expect(hv.pts).toHaveLength(3)
    close(hv.pts[0], 1, 0)
    close(hv.pts[1], 4, 0)
    close(hv.pts[2], 4, 2.5)
    close(hv.label, 4, 0)
    const vh = connectorGeom(box(0, 0), box(4, 3), 'vh')
    close(vh.pts[0], 0, 0.5)
    close(vh.pts[1], 0, 3)
    close(vh.pts[2], 3, 3)
    expect(connectorGeom(box(0, 0), box(4, 0), 'hv').pts).toHaveLength(2)
  })

  it('bend left sale 30° a la izquierda y es simétrico', () => {
    const g = connectorGeom(ell(0, 0, 1, 1), ell(4, 0, 1, 1), 'bend left')
    expect(g.kind).toBe('bezier')
    close(g.pts[0], Math.cos(Math.PI / 6), 0.5)
    close(g.pts[3], 4 - Math.cos(Math.PI / 6), 0.5)
    expect(g.label.y).toBeGreaterThan(0.5)
    close(g.label, 2, g.label.y)
    const r = connectorGeom(ell(0, 0, 1, 1), ell(4, 0, 1, 1), 'bend right')
    expect(r.label.y).toBeCloseTo(-g.label.y, 6)
  })
})
