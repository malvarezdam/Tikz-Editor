import { describe, expect, it } from 'vitest'
import { escapeHtml, hasMath, renderLabel, splitMath } from './latex'

describe('latex', () => {
  it('splitMath separa texto y fórmulas', () => {
    expect(splitMath('Área $\\pi r^2$ cm')).toEqual([
      { math: false, s: 'Área ' },
      { math: true, s: '\\pi r^2' },
      { math: false, s: ' cm' }
    ])
    expect(splitMath('$a$$b$')).toEqual([
      { math: true, s: 'a' },
      { math: true, s: 'b' }
    ])
  })

  it('splitMath: dólar escapado, sin cerrar y vacío', () => {
    expect(splitMath('cuesta \\$5')).toEqual([{ math: false, s: 'cuesta $5' }])
    expect(splitMath('a $b')).toEqual([{ math: false, s: 'a $b' }])
    expect(splitMath('$x \\$ y$')).toEqual([{ math: true, s: 'x \\$ y' }])
    expect(splitMath('$$')).toEqual([])
    expect(splitMath('')).toEqual([])
  })

  it('hasMath', () => {
    expect(hasMath('hola')).toBe(false)
    expect(hasMath('$x$')).toBe(true)
    expect(hasMath('a $b')).toBe(false)
  })

  it('renderLabel escapa el texto y usa KaTeX en fórmulas', () => {
    expect(escapeHtml('a<b & "c"')).toBe('a&lt;b &amp; &quot;c&quot;')
    expect(renderLabel('a<b')).toBe('a&lt;b')
    const html = renderLabel('Área $x^2$')
    expect(html.startsWith('Área ')).toBe(true)
    expect(html).toContain('class="katex"')
  })

  it('renderLabel no lanza con LaTeX inválido', () => {
    expect(() => renderLabel('$\\frac{1$')).not.toThrow()
    expect(renderLabel('$\\frac{1$')).toContain('katex-error')
  })
})
