import { describe, expect, it } from 'vitest'
import { makeRect } from './defaults'
import { nameError } from './names'

describe('nameError', () => {
  it('formato y nombres repetidos', () => {
    const a = { ...makeRect({ x: 0, y: 0 }, 1, 1), name: 'caja' }
    const b = makeRect({ x: 2, y: 0 }, 1, 1)
    const els = [a, b]
    expect(nameError(els, b.id, '')).toBeNull()
    expect(nameError(els, b.id, 'n_2')).toBeNull()
    expect(nameError(els, a.id, 'caja')).toBeNull()
    expect(nameError(els, b.id, 'caja')).toBe('Ya hay otro elemento con ese nombre.')
    for (const bad of ['2a', 'a b', 'a.b', 'a-b', '_a']) {
      expect(nameError(els, b.id, bad)).toBe('Usa letras, números y _ (empieza por letra).')
    }
  })
})
