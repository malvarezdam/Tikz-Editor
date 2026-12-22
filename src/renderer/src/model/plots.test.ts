import { describe, expect, it } from 'vitest'
import { parseTable } from '@/io/csv'
import { axisLimits, axisTicks, joinNames, logMinor, logTicks, polarTicks, splitNames, toAxisCm } from './axis'
import { makeAxis, makeBars, makeBetween, makePlot } from './defaults'
import {
  applyTable,
  barRects,
  barWidth,
  between,
  cellNumber,
  fitLimits,
  pasteAt,
  setBarDir,
  setLog,
  setPolar,
  showAll,
  withoutPlot
} from './plots'
import type { AxisElement } from './types'

const O = { x: 0, y: 0 }
const axis = (o: Partial<AxisElement>): AxisElement => ({ ...makeAxis(O, 6, 4), ...o })
const barAxis = (o: Partial<AxisElement> = {}): AxisElement =>
  axis({ xMin: '0', xMax: '4', yMin: '-1', yMax: '5', plots: [makeBars(0), makeBars(1)], ...o })

describe('escalas', () => {
  it('marcas logarítmicas como las de pgfplots', () => {
    // Comprobadas con pdflatex.
    const cases: [number, number, number, number[]][] = [
      [1, 1000, 6, [0, 1, 2, 3]],
      [0.1, 1e4, 4, [-1, 0, 1, 2, 3, 4]],
      [2, 30, 4, [0.5, 1]],
      [3, 8, 4, [0.6, 0.8]],
      [1e-6, 1e6, 4, [-6, -2, 2, 6]],
      [3e-6, 8e-2, 4, [-5, -4, -3, -2]],
      [1, 1e9, 6, [1, 3, 5, 7, 9]],
      [1, 1e20, 6, [1, 6, 11, 16]],
      [1.5, 9.5, 8, [0.2, 0.4, 0.6, 0.8]],
      [20, 900, 3, [2]],
      [1, 100, 4, [0, 1, 2]],
      [1, 50, 6, [0, 0.5, 1, 1.5]]
    ]
    for (const [a, b, len, exps] of cases) expect([a, b, logTicks(a, b, len).exps]).toEqual([a, b, exps])
    expect(logMinor(1, 100, 6)).toHaveLength(16)
    expect(logMinor(1, 1e9, 6)).toEqual([])
  })

  it('ángulos de unos ejes polares', () => {
    const step = (d: number): number => polarTicks(d / 2)[1]
    expect([2, 3, 4, 5, 7, 9, 12].map(step)).toEqual([90, 45, 45, 45, 30, 15, 15])
  })

  it('de unidades a cm', () => {
    const log = axis({ xLog: true, xMin: '1', xMax: '100' })
    const cm = toAxisCm(log, axisLimits(log)!)
    expect(cm(10, 0)).toEqual({ x: 3, y: 2 })
    expect(cm(-1, 0).x).toBeNaN()
    const polar = axis({ polar: true, yMax: '2' })
    const p = toAxisCm(polar, axisLimits(polar)!)(90, 1)
    expect(p.x).toBeCloseTo(3)
    expect(p.y).toBeCloseTo(3)
    expect(axisLimits(axis({ xLog: true }))).toBeNull()
  })

  it('al pasar a logarítmica, los límites quedan positivos', () => {
    const el = axis({})
    setLog(el, 'y', true)
    expect(axisLimits(el)).toMatchObject({ y0: 0.002, y1: 2 })
    setPolar(el, true)
    expect(axisLimits(el)).not.toBeNull()
  })

  it('nombres de las marcas', () => {
    expect(splitNames('Uno, {a, b}, $f(x,y)$')).toEqual(['Uno', 'a, b', '$f(x,y)$'])
    expect(joinNames(['Uno', 'a, b'])).toBe('Uno, {a, b}')
    const el = axis({ xMin: '0', xMax: '2.5', xNames: 'A, B, C' })
    expect(axisTicks(el, axisLimits(el)!, 'x').ticks).toEqual([
      { v: 1, label: 'A' },
      { v: 2, label: 'B' }
    ])
  })
})

describe('barras', () => {
  it('agrupadas: centradas en su posición, con 2 pt de separación', () => {
    const el = barAxis()
    const [a, b] = el.plots.map((p) => barRects(p, el)[0])
    expect((a.x + b.x + b.w) / 2).toBeCloseTo(1.5)
    expect(b.x - a.x - a.w).toBeCloseTo(2 / 28.4528, 3)
    expect(b.x + b.w - a.x).toBeCloseTo(0.7 * 1.5)
    expect(a.y).toBeCloseTo(4 / 6)
    expect(a.h).toBeCloseTo((2 * 4) / 6)
  })

  it('apiladas: positivos y negativos por separado', () => {
    const el = barAxis({ barStack: true, barWidth: 0.5 })
    el.plots.push(makeBars(2))
    el.plots[1].points[0].y = -1
    const r = el.plots.map((p) => barRects(p, el)[0])
    expect(r.map((b) => b.w)).toEqual([0.5, 0.5, 0.5])
    expect(r[1].y).toBeCloseTo(0)
    expect(r[2].y).toBeCloseTo(((1 + 2) * 4) / 6)
  })

  it('horizontales: giran los datos y los ejes', () => {
    const el = barAxis({ xNames: 'A, B, C' })
    setBarDir(el, 'x')
    expect(el).toMatchObject({ yNames: 'A, B, C', xMin: '-1', yMax: '4' })
    expect(barRects(el.plots[0], el)[0].h).toBeCloseTo(barWidth(el, axisLimits(el)!))
  })

  it('límites: barras enteras, desde 0 y con la suma de las apiladas', () => {
    expect(fitLimits(barAxis())).toEqual({ xMin: '0.5', xMax: '3.5', yMin: '0', yMax: '3' })
    expect(fitLimits(barAxis({ barStack: true }))).toMatchObject({ yMax: '6' })
    expect(fitLimits(barAxis({ yLog: true }))).toMatchObject({ yMin: '1', yMax: '10' })
  })
})

describe('relleno entre curvas', () => {
  const [f, g] = [makePlot('y', 0), makePlot('y', 1)]
  f.exprY = 'x'
  g.exprY = '1/x'
  it('recorta los bordes al dominio', () => {
    const fill = { ...makeBetween(f.id, '', 0), min: '0', max: '1' }
    const b = between(fill, axis({ plots: [f, fill] }))
    if (typeof b === 'string') throw new Error(b)
    expect(b.top[0]).toEqual({ x: 3, y: 2 })
    expect(b.top[b.top.length - 1].x).toBeCloseTo(3.6)
    expect(b.bottom.map((p) => p.y)).toEqual([2, 2])
  })
  it('explica por qué no se puede y desaparece con su curva', () => {
    const fill = makeBetween(f.id, g.id, 0)
    expect(between(fill, axis({ plots: [f, g, fill] }))).toMatch(/partida/)
    expect(withoutPlot([f, g, fill], g.id)).toEqual([f])
  })
})

describe('tablas', () => {
  it('formatos', () => {
    const t = [
      ['1', '2.5'],
      ['3', '-4']
    ]
    for (const s of [
      '1 2.5\n3 -4',
      '1\t2.5\r\n3\t-4\r\n',
      '1;2.5\n3;-4',
      '1,2.5\n3,-4',
      '1, 2.5\n3, -4',
      '(1,2.5) (3,-4)'
    ])
      expect(parseTable(s)).toEqual(t)
    expect(parseTable('1,5 2,5\n3,5 4,5')[0]).toEqual(['1,5', '2,5'])
    expect(parseTable('"a, ""b""",1\n"c\nd",2')).toEqual([
      ['a, "b"', '1'],
      ['c\nd', '2']
    ])
    expect(['1,5', '1.234,5', '1,234.5', '1e3', 'x', ''].map(cellNumber)).toEqual([
      1.5,
      1234.5,
      1234.5,
      1000,
      null,
      null
    ])
  })

  it('una tabla de Excel con cabecera, nombres y varias series', () => {
    const el = barAxis({ plots: [makeBars(0)] })
    const lost = applyTable(
      el,
      el.plots[0].id,
      parseTable('Mes\tVentas\tGastos\nEnero\t3,5\t2\nFebrero, 2ª\t4\t1\nTotal\t-\t-')
    )
    expect(lost).toBe(1)
    expect(el.xNames).toBe('Enero, {Febrero, 2ª}')
    expect(el.plots.map((p) => [p.legend, p.bar, p.points])).toEqual([
      [
        'Ventas',
        true,
        [
          { x: 1, y: 3.5 },
          { x: 2, y: 4 }
        ]
      ],
      [
        'Gastos',
        true,
        [
          { x: 1, y: 2 },
          { x: 2, y: 1 }
        ]
      ]
    ])
  })

  it('los límites solo se ajustan si algo se sale', () => {
    const el = barAxis()
    showAll(el)
    expect(el.yMax).toBe('5')
    el.barStack = true
    showAll(el)
    expect(el.yMax).toBe('6')
  })

  it('una sola columna, y pegar en medio', () => {
    const el = axis({ plots: [makePlot('data', 0)] })
    const [p] = el.plots
    applyTable(el, p.id, [['5'], ['6']])
    expect(p.points).toEqual([
      { x: 1, y: 5 },
      { x: 2, y: 6 }
    ])
    expect(pasteAt(p, 1, 'y', [['7'], ['x'], ['8']])).toBe(1)
    expect(p.points).toEqual([
      { x: 1, y: 5 },
      { x: 2, y: 7 },
      { x: 3, y: 8 }
    ])
  })
})
