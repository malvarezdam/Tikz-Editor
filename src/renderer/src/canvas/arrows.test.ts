import { describe, expect, it } from 'vitest'
import { tipPath, tipSizePt, unitDir } from './arrows'

describe('arrows', () => {
  it('tamaños según el grosor', () => {
    expect(tipSizePt('none', 0.4)).toEqual({ length: 0, width: 0 })
    expect(tipSizePt('stealth', 0.4).length).toBeCloseTo(4.8)
    expect(tipSizePt('latex', 0.4).width).toBeCloseTo(3.6)
    expect(tipSizePt('bar', 0.4)).toEqual({ length: 0, width: 3.6 })
    expect(tipSizePt('circle', 1).length).toBeCloseTo(5.58)
  })

  it('trazados: vértice en la punta, relleno o solo trazo', () => {
    const tip = { x: 10, y: 0 }
    const u = { x: 1, y: 0 }
    const size = { length: 4, width: 2 }
    expect(tipPath('none', tip, u, size)).toBeNull()
    expect(tipPath('latex', tip, u, size)).toEqual({ d: 'M10 0 L6 1 L6 -1 Z', filled: true })
    expect(tipPath('stealth', tip, u, size)).toEqual({ d: 'M10 0 L6 1 L7 0 L6 -1 Z', filled: true })
    expect(tipPath('to', tip, u, size)?.filled).toBe(false)
    expect(tipPath('bar', tip, u, size)).toEqual({ d: 'M10 1 L10 -1', filled: false })
    expect(tipPath('circle', tip, u, size)?.d.startsWith('M10 0 A2 2')).toBe(true)
  })

  it('unitDir', () => {
    expect(unitDir({ x: 0, y: 0 }, { x: 0, y: 3 })).toEqual({ x: 0, y: 1 })
    expect(unitDir({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual({ x: 1, y: 0 })
  })
})
