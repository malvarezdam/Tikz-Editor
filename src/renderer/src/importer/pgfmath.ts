// Expresiones de pgfmath ("2*cos(30)", "1cm+2pt", "sin(deg(\x))"): análisis y evaluación. Ángulos en grados.
import { ParseFail } from './lexer'
import { tr } from '../../../shared/i18n'

export type Pgf =
  /** `unit` = medida con unidad, ya convertida a cm. */
  | { t: 'num'; v: number; unit: boolean }
  /** Variable: `\x`, o un nombre que no es función ni constante (`x` en pgfplots). */
  | { t: 'var'; name: string }
  | { t: 'call'; fn: string; args: Pgf[] }
  | { t: 'neg' | 'not'; a: Pgf }
  | { t: 'bin'; op: string; a: Pgf; b: Pgf }
  | { t: 'if'; c: Pgf; a: Pgf; b: Pgf }

const PT = 2.54 / 72.27
/** cm por unidad. em y ex, con la letra de 10 pt. */
const UNITS: Record<string, number> = {
  cm: 1,
  mm: 0.1,
  in: 2.54,
  pt: PT,
  bp: 2.54 / 72,
  pc: 12 * PT,
  em: 10 * PT,
  ex: 4.306 * PT,
  sp: PT / 65536
}

const D = Math.PI / 180
const FN: Record<string, (...a: number[]) => number> = {
  sin: (a) => Math.sin(a * D),
  cos: (a) => Math.cos(a * D),
  tan: (a) => Math.tan(a * D),
  sec: (a) => 1 / Math.cos(a * D),
  cosec: (a) => 1 / Math.sin(a * D),
  cot: (a) => 1 / Math.tan(a * D),
  asin: (a) => Math.asin(a) / D,
  acos: (a) => Math.acos(a) / D,
  atan: (a) => Math.atan(a) / D,
  atan2: (y, x) => Math.atan2(y, x) / D,
  deg: (a) => a / D,
  rad: (a) => a * D,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  ln: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  pow: Math.pow,
  veclen: Math.hypot,
  abs: Math.abs,
  sign: Math.sign,
  floor: Math.floor,
  ceil: Math.ceil,
  int: Math.trunc,
  frac: (a) => Math.abs(a - Math.trunc(a)),
  round: (a) => Math.sign(a) * Math.round(Math.abs(a)),
  mod: (a, b) => a - b * Math.trunc(a / b),
  Mod: (a, b) => a - b * Math.floor(a / b),
  div: (a, b) => Math.trunc(a / b),
  min: Math.min,
  max: Math.max,
  add: (a, b) => a + b,
  subtract: (a, b) => a - b,
  multiply: (a, b) => a * b,
  divide: (a, b) => a / b,
  neg: (a) => -a,
  factorial: (a) => {
    let p = 1
    for (let k = 2; k <= Math.min(a, 200); k++) p *= k
    return p
  }
}
const CONST: Record<string, number> = { pi: Math.PI, e: Math.E, true: 1, false: 0 }

const TOKEN =
  /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|\\([A-Za-z@]+)|([A-Za-z_][A-Za-z_0-9]*)|(&&|\|\||==|!=|<=|>=|[-+*/^!<>?:,(){}]))/y

interface Token {
  k: 'num' | 'macro' | 'word' | 'op' | 'end'
  s: string
}

function tokens(src: string): Token[] {
  const out: Token[] = []
  const s = src.replace(/[\s\u0001]+$/, '')
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < s.length) {
    const m = TOKEN.exec(s)
    if (!m) throw new ParseFail(tr('No se entiende la expresión «{0}».', src.trim()))
    if (m[1] !== undefined) out.push({ k: 'num', s: m[1] })
    else if (m[2] !== undefined) out.push({ k: 'macro', s: m[2] })
    else if (m[3] !== undefined) out.push({ k: 'word', s: m[3] })
    else out.push({ k: 'op', s: m[4] })
  }
  return out
}

/** Operadores binarios por prioridad, de menor a mayor. */
const LEVELS = [['||'], ['&&'], ['==', '!=', '<', '>', '<=', '>='], ['+', '-'], ['*', '/']]
const END: Token = { k: 'end', s: '' }

/** Analiza una expresión. Lanza ParseFail si no se entiende. */
export function parsePgf(src: string): Pgf {
  const ts = tokens(src)
  let i = 0
  const fail = (): never => {
    throw new ParseFail(tr('No se entiende la expresión «{0}».', src.trim()))
  }
  const cur = (): Token => ts[i] ?? END
  const isOp = (s: string): boolean => cur().k === 'op' && cur().s === s
  const eat = (s: string): boolean => (isOp(s) ? (i++, true) : false)
  const need = (s: string): void => void (eat(s) || fail())

  const cond = (): Pgf => {
    const c = binary(0)
    if (!eat('?')) return c
    const a = cond()
    need(':')
    return { t: 'if', c, a, b: cond() }
  }
  const binary = (lvl: number): Pgf => {
    if (lvl === LEVELS.length) return unary()
    let a = binary(lvl + 1)
    for (;;) {
      if (cur().k === 'op' && LEVELS[lvl].includes(cur().s)) {
        const op = ts[i++].s
        a = { t: 'bin', op, a, b: binary(lvl + 1) }
      } else if (lvl === LEVELS.length - 1 && cur().k === 'word' && cur().s === 'r') {
        // Sufijo de radianes: afecta a todo el producto ("pi/2 r" = deg(pi/2)), pero no a las sumas.
        i++
        a = { t: 'call', fn: 'deg', args: [a] }
      } else return a
    }
  }
  const unary = (): Pgf => {
    if (eat('-')) return { t: 'neg', a: unary() }
    if (eat('+')) return unary()
    if (eat('!')) return { t: 'not', a: unary() }
    return power()
  }
  const power = (): Pgf => {
    let a = atom()
    while (eat('^')) a = { t: 'bin', op: '^', a, b: isOp('-') || isOp('+') ? signed() : atom() }
    while (eat('!')) a = { t: 'call', fn: 'factorial', args: [a] }
    return a
  }
  const signed = (): Pgf => {
    const neg = ts[i++].s === '-'
    const a = atom()
    return neg ? { t: 'neg', a } : a
  }
  /** Tras un paréntesis o un número puede ir una unidad. */
  const suffix = (a: Pgf): Pgf => {
    const t = cur()
    if (t.k !== 'word') return a
    if (Object.hasOwn(UNITS, t.s)) {
      i++
      if (a.t === 'num') return { t: 'num', v: a.v * UNITS[t.s], unit: true }
      return { t: 'bin', op: '*', a, b: { t: 'num', v: UNITS[t.s], unit: true } }
    }
    return a
  }
  const atom = (): Pgf => {
    const t = cur()
    i++
    if (t.k === 'num') return suffix({ t: 'num', v: Number(t.s), unit: false })
    if (t.k === 'macro') return { t: 'var', name: t.s }
    if (t.k === 'word') {
      if (Object.hasOwn(FN, t.s)) {
        const args: Pgf[] = []
        if (!eat('(')) return { t: 'call', fn: t.s, args: [atom()] }
        do args.push(cond())
        while (eat(','))
        need(')')
        return { t: 'call', fn: t.s, args }
      }
      return { t: 'var', name: t.s }
    }
    if (t.s === '(' || t.s === '{') {
      const a = cond()
      need(t.s === '(' ? ')' : '}')
      return suffix(a)
    }
    return fail()
  }
  const out = cond()
  if (cur() !== END) fail()
  return out
}

interface Val {
  v: number
  unit: boolean
}

/** Valor con las variables de `env`. Lanza ParseFail si falta alguna. */
export function evalPgf(n: Pgf, env: Record<string, number> = {}): Val {
  const num = (v: number, unit = false): Val => ({ v, unit })
  const ev = (m: Pgf): Val => {
    switch (m.t) {
      case 'num':
        return m
      case 'var':
        if (Object.hasOwn(env, m.name)) return num(env[m.name])
        if (Object.hasOwn(CONST, m.name)) return num(CONST[m.name])
        throw new ParseFail(tr('No se conoce el valor de «{0}».', m.name))
      case 'call': {
        const a = m.args.map(ev)
        const same = ['min', 'max', 'abs', 'veclen', 'neg', 'add', 'subtract'].includes(m.fn)
        return num(FN[m.fn](...a.map((x) => x.v)), same && a.some((x) => x.unit))
      }
      case 'neg': {
        const a = ev(m.a)
        return num(-a.v, a.unit)
      }
      case 'not':
        return num(ev(m.a).v === 0 ? 1 : 0)
      case 'if':
        return ev(m.c).v !== 0 ? ev(m.a) : ev(m.b)
      case 'bin': {
        let a = ev(m.a)
        let b = ev(m.b)
        switch (m.op) {
          case '*':
            return num(a.v * b.v, a.unit || b.unit)
          case '/':
            return num(a.v / b.v, a.unit && !b.unit)
          case '^':
            return num(a.v ** b.v, a.unit)
          case '&&':
            return num(a.v !== 0 && b.v !== 0 ? 1 : 0)
          case '||':
            return num(a.v !== 0 || b.v !== 0 ? 1 : 0)
        }
        // Al sumar o comparar una medida con un número suelto, pgfmath toma el número como pt.
        if (a.unit !== b.unit) {
          if (a.unit) b = num(b.v * PT, true)
          else a = num(a.v * PT, true)
        }
        switch (m.op) {
          case '+':
            return num(a.v + b.v, a.unit)
          case '-':
            return num(a.v - b.v, a.unit)
          case '==':
            return num(a.v === b.v ? 1 : 0)
          case '!=':
            return num(a.v !== b.v ? 1 : 0)
          case '<':
            return num(a.v < b.v ? 1 : 0)
          case '>':
            return num(a.v > b.v ? 1 : 0)
          case '<=':
            return num(a.v <= b.v ? 1 : 0)
          default:
            return num(a.v >= b.v ? 1 : 0)
        }
      }
    }
  }
  return ev(n)
}

/** Valor de una expresión: `v` en cm si `unit`. null si no se puede calcular. */
export function pgfValue(src: string, env?: Record<string, number>): Val | null {
  try {
    const { v, unit } = evalPgf(parsePgf(src), env)
    return Number.isFinite(v) ? { v, unit } : null
  } catch (e) {
    if (e instanceof ParseFail) return null
    throw e
  }
}
