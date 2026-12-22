import { describe, expect, it } from 'vitest'
import { lineClick, lineFinish } from './line'

const p = (x: number, y: number) => ({ x, y })

describe('herramienta línea', () => {
  it('añade puntos e ignora el clic repetido', () => {
    let s = lineClick([], p(0, 0), 0.2)
    expect(s).toEqual({ kind: 'continue', points: [p(0, 0)] })
    s = lineClick(s.points, p(0, 0), 0.2)
    expect(s.points).toHaveLength(1)
    s = lineClick(s.points, p(2, 0), 0.2)
    expect(s).toEqual({ kind: 'continue', points: [p(0, 0), p(2, 0)] })
  })

  it('cierra al volver cerca del primer punto con 3 o más', () => {
    const two = [p(0, 0), p(2, 0)]
    expect(lineClick(two, p(0.1, 0), 0.2).kind).toBe('continue')
    const three = [...two, p(2, 2)]
    expect(lineClick(three, p(0.1, 0.1), 0.2)).toEqual({ kind: 'finish', points: three, closed: true })
    expect(lineClick(three, p(0.5, 0.5), 0.2).kind).toBe('continue')
  })

  it('terminar necesita 2 puntos', () => {
    expect(lineFinish([p(0, 0)])).toBeNull()
    expect(lineFinish([p(0, 0), p(1, 1)])).toEqual([p(0, 0), p(1, 1)])
  })
})
