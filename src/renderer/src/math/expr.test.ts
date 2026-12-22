import { describe, expect, it } from 'vitest'
import { compileExpr, constValue, renameVar } from './expr'
import { exprToTikz, hasExtremeConst } from './toTikz'

const val = (src: string, x: number): number => {
  const r = compileExpr(src, 'x')
  if (!r.ok) throw new Error(r.error)
  return r.expr.f(x)
}
const err = (src: string, v = 'x'): string => {
  const r = compileExpr(src, v)
  return r.ok ? '' : r.error
}

describe('compileExpr', () => {
  it('evalúa en radianes, con producto implícito, alias y trozos', () => {
    expect(val('2x^2 + 1', 3)).toBe(19)
    expect(val('sen(x)', Math.PI / 2)).toBe(1)
    expect(val('-x^2', 3)).toBe(-9)
    expect(val('x**2 + π', 0)).toBeCloseTo(Math.PI)
    expect(val('x < 0 ? 0 : x', -2)).toBe(0)
    expect(val('x < 0 ? 0 : x', 2)).toBe(2)
    expect(val('mod(x, 3)', -2)).toBe(1)
  })

  it('fuera del dominio da valores no finitos, sin lanzar', () => {
    expect(val('sqrt(x)', -1)).toBeNaN()
    expect(val('ln(x)', 0)).toBe(-Infinity)
    expect(val('1/x', 0)).toBe(Infinity)
    expect(val('x^(1/3)', -8)).toBeNaN()
    expect(val('cbrt(x)', -8)).toBe(-2)
  })

  it('errores comprensibles', () => {
    expect(err('')).toBe('Escribe una expresión.')
    expect(err('sin(')).toMatch(/incompleta/)
    expect(err('y + 1')).toMatch(/"y" no se conoce; la variable es x/)
    expect(err('log(x)')).toMatch(/ln .*log10/)
    expect(err('x(x+1)')).toMatch(/Falta un \*/)
    expect(err('foo(x)')).toMatch(/"foo" no se conoce/)
    expect(err('toString(x)')).toMatch(/no se conoce/)
    expect(err('sin + 1')).toMatch(/Falta el argumento/)
    expect(err('atan2(x)')).toMatch(/argumentos/)
    expect(err('x = 2')).not.toBe('')
    expect(err('[1, 2]')).not.toBe('')
  })

  it('constantes y cambio de variable', () => {
    expect(constValue('-2*pi')).toBeCloseTo(-2 * Math.PI)
    expect(constValue('x')).toBeNull()
    expect(constValue('1/0')).toBeNull()
    expect(renameVar('2x + max(x, exp(x))', 'x', 't')).toBe('2t + max(t, exp(t))')
  })
})

describe('exprToTikz', () => {
  const t = (s: string): string | null => exprToTikz(s, 'x')
  it('trigonometría en grados y potencias con base entre paréntesis', () => {
    expect(t('sin(x)')).toBe('sin(deg(\\x))')
    expect(t('x^2')).toBe('(\\x)^2')
    expect(t('atan(x)')).toBe('rad(atan(\\x))')
    expect(t('sen(2x)^2')).toBe('sin(deg(2*\\x))^2')
    expect(t('e^(-x^2)')).toBe('exp(-(\\x)^2)')
    expect(t('2^x')).toBe('2^(\\x)')
    expect(t('x^(1/2)')).toBe('(\\x)^(1/2)')
  })

  it('solo los paréntesis necesarios', () => {
    expect(t('((x+1))*(x-1)')).toBe('(\\x+1)*(\\x-1)')
    expect(t('1-(x-1)')).toBe('1-(\\x-1)')
    expect(t('1+(x-1)')).toBe('1+(\\x-1)')
    expect(t('(x*2)/3')).toBe('\\x*2/3')
    expect(t('x/(2*3)')).toBe('\\x/(2*3)')
    expect(t('2*(-x)')).toBe('2*(-\\x)')
    expect(t('-(x+1)')).toBe('-(\\x+1)')
    expect(t('(x^2)^3')).toBe('((\\x)^2)^3')
    expect(t('x<=0 and x>-5 ? 0 : x')).toBe('\\x<=0 && \\x>-5 ? 0 : \\x')
    expect(t('2*(x<0 ? 1 : 2)')).toBe('2*(\\x<0 ? 1 : 2)')
  })

  it('constantes extremas y expresión no válida', () => {
    expect(hasExtremeConst('1e-6*x', 'x')).toBe(true)
    expect(hasExtremeConst('0.5*x + 0', 'x')).toBe(false)
    expect(t('foo(')).toBeNull()
  })
})
