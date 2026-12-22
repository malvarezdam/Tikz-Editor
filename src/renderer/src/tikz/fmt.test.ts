import { describe, expect, it } from 'vitest'
import { fmt, fmtPoint, texText } from './fmt'
import { ColorNamer, xcolorName } from './color'

describe('fmt', () => {
  it('fmt quita ceros y -0', () => {
    expect(fmt(1.5, 2)).toBe('1.5')
    expect(fmt(2, 2)).toBe('2')
    expect(fmt(1 / 3, 2)).toBe('0.33')
    expect(fmt(-0.001, 2)).toBe('0')
    expect(fmt(-2.256, 1)).toBe('-2.3')
    expect(fmtPoint({ x: 0.125, y: -1 }, 2)).toBe('(0.13,-1)')
  })

  it('texText escapa fuera de fórmulas', () => {
    expect(texText('50% & #1')).toBe('50\\% \\& \\#1')
    expect(texText('ya \\% escapado')).toBe('ya \\% escapado')
    expect(texText('$a & b$ y c')).toBe('$a & b$ y c')
    expect(texText('uno\ndos\n')).toBe('uno \\\\ dos')
    expect(texText('\\textbf{x}')).toBe('\\textbf{x}')
  })
})

describe('color', () => {
  it('xcolorName: base, tinte y desconocido', () => {
    expect(xcolorName('#FF0000')).toBe('red')
    expect(xcolorName('#808080')).toBe('gray')
    expect(xcolorName('#ccccff')).toBe('blue!20')
    expect(xcolorName('#ff8080')).toBe('red!50')
    expect(xcolorName('#123456')).toBeNull()
  })

  it('ColorNamer define una vez cada color sin nombre, en orden', () => {
    const c = new ColorNamer()
    expect(c.name('#123456')).toBe('c1')
    expect(c.name('#0000ff')).toBe('blue')
    expect(c.name('#ABCDEF')).toBe('c2')
    expect(c.name('#123456')).toBe('c1')
    expect(c.definitions()).toEqual(['\\definecolor{c1}{HTML}{123456}', '\\definecolor{c2}{HTML}{ABCDEF}'])
  })
})
