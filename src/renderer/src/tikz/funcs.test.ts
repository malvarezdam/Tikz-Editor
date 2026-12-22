import { describe, expect, it } from 'vitest'
import type { FuncElement } from '@/model/types'
import { emptyDoc, makeFunc } from '@/model/defaults'
import { ColorNamer } from './color'
import { exportTikz } from './export'
import { funcCode } from './funcs'
import { renderCode } from './nodes'

const code = (over: Partial<FuncElement>): string | null => {
  const c = funcCode({ ...makeFunc({ x: 0, y: 0 }), ...over }, new ColorNamer(), 2)
  return c ? renderCode(c) : null
}

describe('exportar funciones', () => {
  it('y = f(x), con lo mínimo', () => {
    expect(code({})).toBe('\\draw[domain=-pi:pi, samples=50, smooth] plot (\\x, {sin(deg(\\x))});')
    expect(code({ exprY: '2*x', min: '0', max: '1', samples: 25, smooth: false })).toBe(
      '\\draw[domain=0:1] plot (\\x, 2*\\x);'
    )
  })

  it('origen, escalas y etiqueta', () => {
    expect(code({ pos: { x: 1, y: -2 }, scaleX: 0.5, scaleY: 2, text: '$f$' })).toBe(
      '\\draw[domain=-pi:pi, samples=50, smooth, shift={(1,-2)}, xscale=0.5, yscale=2] plot (\\x, {sin(deg(\\x))}) node[right] {$f$};'
    )
    expect(code({ scaleX: 2, scaleY: 2 })).toContain('smooth, scale=2]')
  })

  it('paramétrica', () => {
    expect(code({ mode: 'param', exprX: 'cos(t)', exprY: 't/2', min: '0', max: '2*pi' })).toBe(
      '\\draw[variable=\\t, domain=0:2*pi, samples=50, smooth] plot ({cos(deg(\\t))}, \\t/2);'
    )
  })

  it('por tramos si hay asíntotas; con puntos si TeX no puede calcularla', () => {
    expect(code({ exprY: '1/x', min: '-5', max: '5', yMin: '-4', yMax: '4' })).toBe(
      '\\draw[samples=50, smooth] plot[domain=-5:-0.25] (\\x, 1/\\x) plot[domain=0.25:5] (\\x, 1/\\x);'
    )
    expect(code({ exprY: '1000000*x', scaleY: 0.01, min: '0', max: '0.001', samples: 2, pos: { x: 1, y: 1 } })).toBe(
      '\\draw[smooth] plot coordinates {(1,1) (1,11)};'
    )
  })

  it('nada que dibujar: no se exporta', () => {
    expect(code({ exprY: 'sqrt(-1-x^2)' })).toBeNull()
    expect(code({ hidden: true })).toBeNull()
    expect(exportTikz({ ...emptyDoc(), elements: [makeFunc({ x: 0, y: 0 })] })).toContain('  \\draw[domain=')
  })
})
