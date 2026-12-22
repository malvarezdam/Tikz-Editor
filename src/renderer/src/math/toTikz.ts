// Traduce una expresión (árbol de mathjs) a la sintaxis de pgfmath, con los paréntesis justos.
import { compileExpr, fnName, type RawNode } from './expr'

/** Prioridad de cada operación: se ponen paréntesis cuando el hijo ata menos que lo que pide el padre. */
const COND = 0
const OR = 1
const AND = 2
const CMP = 3
const ADD = 4
const MUL = 5
const VAR = 6
const POW = 7
const ATOM = 8

interface Code {
  s: string
  lvl: number
}

/** Operadores binarios: símbolo, prioridad y lo que exigen a la izquierda y a la derecha. */
const BIN: Record<string, [sym: string, lvl: number, left: number, right: number]> = {
  add: ['+', ADD, ADD, MUL],
  subtract: ['-', ADD, ADD, MUL],
  multiply: ['*', MUL, MUL, VAR],
  divide: ['/', MUL, MUL, VAR],
  smaller: ['<', CMP, ADD, ADD],
  larger: ['>', CMP, ADD, ADD],
  smallerEq: ['<=', CMP, ADD, ADD],
  largerEq: ['>=', CMP, ADD, ADD],
  equal: ['==', CMP, ADD, ADD],
  unequal: ['!=', CMP, ADD, ADD],
  and: [' && ', AND, CMP, CMP],
  or: [' || ', OR, AND, AND]
}

/** Funciones cuyo nombre o argumento cambia. Las trigonométricas de TikZ trabajan en grados. */
const RENAME: Record<string, string> = { csc: 'cosec', mod: 'Mod' }
const DEG_IN = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot'])
const DEG_OUT = new Set(['asin', 'acos', 'atan', 'atan2'])

function wrap(c: Code, min: number): string {
  return c.lvl < min ? `(${c.s})` : c.s
}

/**
 * Dónde se usará: en un `plot` de TikZ la variable es `\\x`; en pgfplots es `x`, sin límite de tamaño de los números.
 * En ejes polares ('polar') es como en pgfplots, pero `x` llega en grados. 'holes': pgfplots, y la función no existe en
 * parte del dominio.
 */
export type Target = 'tikz' | 'pgfplots' | 'polar' | 'holes'

/** Número con hasta 5 decimales (la precisión de TeX), nunca en notación científica. */
function num(v: number): string {
  return String(Number(v.toFixed(5)))
}

function conv(n: RawNode, variable: string, target: Target): Code {
  switch (n.type) {
    case 'ParenthesisNode':
      return conv(n.content!, variable, target)
    case 'ConstantNode':
      return { s: target === 'tikz' ? num(n.value as number) : String(n.value), lvl: ATOM }
    case 'SymbolNode':
      if (target === 'polar' && n.name === variable) return { s: `rad(${variable})`, lvl: ATOM }
      if (target !== 'tikz') return { s: n.name!, lvl: ATOM }
      // TeX sustituye la variable por su valor, que puede ser negativo: por eso ata menos que una potencia.
      return n.name === variable ? { s: `\\${variable}`, lvl: VAR } : { s: n.name!, lvl: ATOM }
    case 'OperatorNode': {
      const a = n.args!.map((x) => conv(x, variable, target))
      const fn = n.fn as string
      if (fn === 'unaryPlus') return a[0]
      if (fn === 'unaryMinus') return { s: `-${wrap(a[0], MUL)}`, lvl: ADD }
      if (fn === 'pow') {
        // e^u → exp(u). El exponente va entre paréntesis salvo que sea un número o un nombre.
        if (a[0].s === 'e') return { s: `exp(${a[1].s})`, lvl: ATOM }
        return { s: `${wrap(a[0], ATOM)}^${wrap(a[1], ATOM)}`, lvl: POW }
      }
      const [sym, lvl, left, right] = BIN[fn]
      return { s: `${wrap(a[0], left)}${sym}${wrap(a[1], right)}`, lvl }
    }
    case 'FunctionNode': {
      const name = fnName(n)
      // sin(u*pi/180) → sin(u): TikZ ya cuenta en grados.
      const deg = DEG_IN.has(name) ? degrees(n.args![0], variable, target) : null
      if (deg) return { s: `${RENAME[name] ?? name}(${deg.s})`, lvl: ATOM }
      const a = n.args!.map((x) => conv(x, variable, target))
      if (name === 'cbrt') return { s: `sign(${a[0].s})*abs(${a[0].s})^(1/3)`, lvl: MUL }
      // pgfplots no tiene Mod.
      if (name === 'mod' && target !== 'tikz') {
        const [u, m] = a
        const div = `${wrap(u, MUL)}/${wrap(m, VAR)}`
        return { s: `${wrap(u, ADD)}-${wrap(m, MUL)}*floor(${div})`, lvl: ADD }
      }
      // Fuera de [-1, 1] TeX se detiene con un error: así da «no existe», como sqrt.
      if (target === 'holes' && (name === 'asin' || name === 'acos')) {
        const [u] = a
        return { s: `rad(${name}(max(-1,min(1,${u.s}))))+0*sqrt(1-${wrap(u, ATOM)}^2)`, lvl: ADD }
      }
      const args = a.map((x) => x.s).join(',')
      const s = `${RENAME[name] ?? name}(${DEG_IN.has(name) ? `deg(${args})` : args})`
      return { s: DEG_OUT.has(name) ? `rad(${s})` : s, lvl: ATOM }
    }
    default:
      return {
        s: `${wrap(conv(n.condition!, variable, target), OR)} ? ${wrap(conv(n.trueExpr!, variable, target), OR)} : ${wrap(conv(n.falseExpr!, variable, target), OR)}`,
        lvl: COND
      }
  }
}

/** Si `n` es `u*pi/180`, devuelve `u`. */
function inDegrees(n: RawNode): RawNode | null {
  if (n.type === 'ParenthesisNode') return inDegrees(n.content!)
  const [top, by] = n.fn === 'divide' ? n.args! : []
  if (!top || by.value !== 180 || top.fn !== 'multiply') return null
  return top.args![1].name === 'pi' ? top.args![0] : null
}

/** El ángulo `n` ya en grados, si sale sin convertir nada; si no, null. */
function degrees(n: RawNode, variable: string, target: Target): Code | null {
  const u = inDegrees(n)
  if (u) return conv(u, variable, target)
  if (target !== 'polar') return null
  // Múltiplos de la variable, que ya está en grados: x, 2*x, x/3, -x.
  if (n.type === 'ParenthesisNode') return degrees(n.content!, variable, target)
  if (n.type === 'SymbolNode' && n.name === variable) return { s: variable, lvl: ATOM }
  if (n.type !== 'OperatorNode') return null
  const [a, b] = n.args!
  if (n.fn === 'unaryMinus') {
    const c = degrees(a, variable, target)
    return c && { s: `-${wrap(c, MUL)}`, lvl: ADD }
  }
  if (n.fn === 'divide' && b.type === 'ConstantNode') {
    const c = degrees(a, variable, target)
    return c && { s: `${wrap(c, MUL)}/${conv(b, variable, target).s}`, lvl: MUL }
  }
  if (n.fn === 'multiply' && a.type === 'ConstantNode') {
    const c = degrees(b, variable, target)
    return c && { s: `${conv(a, variable, target).s}*${wrap(c, VAR)}`, lvl: MUL }
  }
  return null
}

/** Expresión en sintaxis pgfmath (`other` = segunda variable, solo para pgfplots): "x^2 sin(x)" → `(\x)^2*sin(deg(\x))`. Si no es válida: null. */
export function exprToTikz(src: string, variable: string, target: Target = 'tikz', other = ''): string | null {
  const r = compileExpr(src, variable, other)
  return r.ok ? conv(r.expr.node as unknown as RawNode, variable, target).s : null
}

/** ¿Lleva constantes que TeX redondearía a algo muy distinto (muy pequeñas) o que no puede leer (muy grandes)? */
export function hasExtremeConst(src: string, variable: string): boolean {
  const r = compileExpr(src, variable)
  if (!r.ok) return false
  let bad = false
  r.expr.node.traverse((n) => {
    const v = (n as unknown as RawNode).value
    if (n.type === 'ConstantNode' && typeof v === 'number' && v !== 0 && (Math.abs(v) < 0.005 || Math.abs(v) > 16000))
      bad = true
  })
  return bad
}
