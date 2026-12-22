import { describe, expect, it } from 'vitest'
import { boxSelection, clickSelection } from './select'

describe('select', () => {
  it('clic en vacío sin Shift vacía', () => {
    expect(clickSelection(['a'], null, false)).toEqual([])
  })

  it('clic en vacío con Shift conserva', () => {
    expect(clickSelection(['a'], null, true)).toEqual(['a'])
  })

  it('clic sin Shift en no seleccionado', () => {
    expect(clickSelection(['a'], 'b', false)).toEqual(['b'])
  })

  it('clic sin Shift en ya seleccionado conserva el grupo', () => {
    expect(clickSelection(['a', 'b'], 'b', false)).toEqual(['a', 'b'])
  })

  it('Shift alterna', () => {
    expect(clickSelection(['a'], 'b', true)).toEqual(['a', 'b'])
    expect(clickSelection(['a', 'b'], 'a', true)).toEqual(['b'])
  })

  it('recuadro', () => {
    expect(boxSelection(['a'], ['b', 'c'], false)).toEqual(['b', 'c'])
    expect(boxSelection(['a', 'b'], ['b', 'c'], true)).toEqual(['a', 'b', 'c'])
  })
})
