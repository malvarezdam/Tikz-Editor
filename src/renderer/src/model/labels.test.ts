import { describe, expect, it } from 'vitest'
import { makeGrid, makeRect, makeText } from './defaults'
import { layerLabel } from './labels'

describe('layerLabel', () => {
  it('tipo, nombre o primera línea del texto, recortada', () => {
    expect(layerLabel(makeGrid({ x: 0, y: 0 }, 1, 1))).toBe('Rejilla')
    expect(layerLabel(makeRect({ x: 0, y: 0 }, 1, 1))).toBe('Rectángulo')
    expect(layerLabel({ ...makeRect({ x: 0, y: 0 }, 1, 1), text: 'A', name: 'n1' })).toBe('Rectángulo: n1')
    expect(layerLabel(makeText({ x: 0, y: 0 }, '  Hola\nmundo'))).toBe('Texto: Hola')
    expect(layerLabel(makeText({ x: 0, y: 0 }, 'abcdefghijklmnopqrstuvwxyz'))).toBe('Texto: abcdefghijklmnopqrstuvw…')
  })
})
