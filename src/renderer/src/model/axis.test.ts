import { describe, expect, it } from 'vitest'
import { autoTicks, plotGeom, tickSet, tickText } from './axis'
import { fitLimits } from './plots'
import { makeAxis, makePlot } from './defaults'
import type { Plot } from './types'

const plot = (kind: Plot['kind'], p: Partial<Plot>): Plot => ({ ...makePlot(kind, 0), ...p })

describe('marcas como las de pgfplots', () => {
  it('automáticas', () => {
    // Comprobadas con pdflatex.
    expect(autoTicks(-5, 5, 6)).toEqual([-4, -2, 0, 2, 4])
    expect(autoTicks(-2, 2, 4)).toEqual([-2, -1, 0, 1, 2])
    expect(autoTicks(0, 12000, 4)).toEqual([0, 5000, 10000])
    expect(autoTicks(0.1, 0.75, 4)).toEqual([0.2, 0.4, 0.6])
    expect(autoTicks(2, 8, 6)).toEqual([2, 4, 6, 8])
  })

  it('potencia común y textos', () => {
    expect(tickSet('', 0, 12000, 4)).toMatchObject({
      exp: 4,
      ticks: [{ label: '0' }, { label: '0.5' }, { label: '1' }]
    })
    expect(tickSet('', 0, 0.05, 6)).toMatchObject({ exp: -2 })
    expect(tickSet('', 0, 5000, 4)).toMatchObject({ exp: 0 })
    expect(tickText(4000)).toBe('4,000')
    expect(tickText(-0.125)).toBe('−0.13')
    expect(tickText(0.05)).toBe('$5\\cdot 10^{-2}$')
  })

  it('listas del usuario', () => {
    expect(tickSet('no', 0, 1, 4).ticks).toEqual([])
    expect(tickSet('0, 0.5, 3', 0, 1, 4).ticks.map((t) => t.label)).toEqual(['0', '0.5'])
    expect(tickSet('0, pi/2, 2*pi', 0, 7, 4)).toMatchObject({
      custom: true,
      ticks: [{ label: '$0$' }, { label: '$\\pi /2$' }, { label: '$2\\pi$' }]
    })
  })
})

describe('gráficos', () => {
  const axis = { ...makeAxis({ x: 0, y: 0 }, 5, 4), yMin: '-5', yMax: '5' }

  it('en cm desde la esquina de los ejes', () => {
    const g = plotGeom(
      plot('data', {
        points: [
          { x: -5, y: -5 },
          { x: 0, y: 5 }
        ]
      }),
      axis
    )!
    expect(g.pieces[0].pts).toEqual([
      { x: 0, y: 0 },
      { x: 2.5, y: 4 }
    ])
  })

  it('una asíntota parte la curva; una curva que solo se sale no se parte', () => {
    expect(plotGeom(plot('y', { exprY: '1/x' }), axis)!.pieces).toHaveLength(2)
    const p = plotGeom(plot('y', { exprY: 'x^2' }), axis)!.pieces
    expect(p.map((s) => [s.a, s.b])).toEqual([[-5, 5]])
  })

  it('límites que abarcan los datos', () => {
    const el = {
      ...axis,
      plots: [
        plot('data', {
          points: [
            { x: 0.3, y: 12 },
            { x: 9.7, y: 88 }
          ]
        })
      ]
    }
    expect(fitLimits(el)).toEqual({ xMin: '0', xMax: '10', yMin: '10', yMax: '90' })
    expect(fitLimits(axis)).toBeNull()
  })
})
