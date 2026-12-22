import { compileExpr, constValue } from '@/math/expr'
import { tr } from '../../../shared/i18n'

/**
 * Comprobación de un campo con un número o una constante como 2*pi, que debe cumplir `rule` (si no, el error es
 * `msg`). `optional`: también vale vacío.
 */
export function checkConst(rule: (n: number) => boolean, msg: string, optional = false) {
  return (text: string): string | null => {
    if (optional && text === '') return null
    const r = compileExpr(text, '')
    if (!r.ok) return r.error
    const n = constValue(text)
    return n === null ? tr('No es un número.') : rule(n) ? null : msg
  }
}

/** Valor de una constante; vacía o no válida: `empty`. */
export function num(s: string, empty: number): number {
  return s === '' ? empty : (constValue(s) ?? empty)
}
