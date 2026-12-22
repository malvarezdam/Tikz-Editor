import { describe, expect, it } from 'vitest'
import { clean, groupEnd, lineAt, splitTop, stripComments, substitute, unbrace } from './lexer'
import { optValue, parseOpts } from './optparse'
import { pgfValue } from './pgfmath'

describe('lexer', () => {
  it('quita comentarios como TeX, sin tocar \\% ni perder la cuenta de líneas', () => {
    const s = stripComments('a% uno\n   b 5\\% c % fin\nd')
    expect(clean(s)).toBe('ab 5\\% c d')
    expect(lineAt(s, s.indexOf('d'))).toBe(3)
  })

  it('grupos: anidados, con cierres escapados y corchetes dentro de llaves', () => {
    expect(groupEnd('{a{b}\\}}x', 0)).toBe(8)
    expect(groupEnd('[a={]}]x', 0)).toBe(7)
    expect(() => groupEnd('{a', 0)).toThrow('Falta cerrar')
    expect(splitTop('a,{b,c},f(1,2)', ',')).toEqual(['a', '{b,c}', 'f(1,2)'])
    expect([unbrace('{a}'), unbrace('{a}{b}')]).toEqual(['a', '{a}{b}'])
  })

  it('sustituye macros enteras', () => {
    expect(substitute('\\r+\\rho', new Map([['r', '2']]))).toBe('2+\\rho')
  })
})

describe('opciones', () => {
  it('claves, valores y estilos anidados', () => {
    expect(parseOpts('red, line  width = 2pt, -{Stealth}, s/.style={draw, fill=blue!20},, >=stealth')).toEqual([
      { key: 'red', value: null },
      { key: 'line width', value: '2pt' },
      { key: '-{Stealth}', value: null },
      { key: 's/.style', value: 'draw, fill=blue!20' },
      { key: '>', value: 'stealth' }
    ])
  })

  it('gana el último valor', () => {
    const o = parseOpts('a=1, b, a=2')
    expect([optValue(o, 'a'), optValue(o, 'b'), optValue(o, 'c')]).toEqual(['2', null, undefined])
  })
})

describe('pgfmath', () => {
  it.each([
    ['1+2*3', 7],
    ['-2^2', -4],
    ['2^-1', 0.5],
    ['sin(30)', 0.5],
    ['sin(pi/2 r)', 1],
    ['sin(deg(pi/2))', 1],
    ['max(1,2,3)', 3],
    ['mod(-5,3)', -2],
    ['Mod(-5,3)', 1],
    ['1<2 ? 10 : 20', 10],
    ['2*(3-1)/4', 1],
    ['1.5e2', 150],
    ['1+pi/2 r', 91],
    ['2*3!', 12]
  ])('%s = %d', (src, v) => {
    const r = pgfValue(src)
    expect(r?.v).toBeCloseTo(v, 9)
    expect(r?.unit).toBe(false)
  })

  it('medidas en cm', () => {
    expect(pgfValue('10mm')).toEqual({ v: 1, unit: true })
    expect(pgfValue('72.27pt')!.v).toBeCloseTo(2.54, 9)
    expect(pgfValue('2*1cm+0.5cm')).toEqual({ v: 2.5, unit: true })
  })

  it('variables, y null si no se entiende', () => {
    expect(pgfValue('\\x^2+x', { x: 3 })?.v).toBe(12)
    for (const s of ['\\x', '1+', '(1', '1 2', '', '1/0', '#']) expect(pgfValue(s)).toBeNull()
  })
})
