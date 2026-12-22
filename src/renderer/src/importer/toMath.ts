// De la sintaxis de pgfmath a la de la aplicación (mathjs, en radianes): lo contrario de math/toTikz.ts.
import { compileExpr, constValue } from '@/math/expr'
import { ParseFail } from './lexer'
import { parsePgf, type Pgf } from './pgfmath'
import { tr } from '../../../shared/i18n'

const [COND, OR, AND, CMP, ADD, MUL, VAR, POW, ATOM] = [0, 1, 2, 3, 4, 5, 6, 7, 8]

interface Code {
  s: string
  lvl: number
}

const BIN: Record<string, [sym: string, lvl: number, left: number, right: number]> = {
  '+': ['+', ADD, ADD, MUL],
  '-': ['-', ADD, ADD, MUL],
  '*': ['*', MUL, MUL, VAR],
  '/': ['/', MUL, MUL, VAR],
  '^': ['^', POW, ATOM, ATOM],
  '&&': [' and ', AND, CMP, CMP],
  '||': [' or ', OR, AND, AND]
}
for (const op of ['<', '>', '<=', '>=', '==', '!=']) BIN[op] = [op, CMP, ADD, ADD]

/** Funciones que se llaman igual en los dos sitios. */
const SAME = new Set('sinh cosh tanh exp ln log10 log2 sqrt abs sign floor ceil round min max'.split(' '))
const DEG_IN: Record<string, string> = { sin: 'sin', cos: 'cos', tan: 'tan', sec: 'sec', cosec: 'csc', cot: 'cot' }
const DEG_OUT = new Set(['asin', 'acos', 'atan', 'atan2'])

function wrap(c: Code, min: number): string {
  return c.lvl < min ? `(${c.s})` : c.s
}

function call(fn: string, args: Code[]): Code {
  return { s: `${fn}(${args.map((a) => a.s).join(', ')})`, lvl: ATOM }
}

/** 'rad': pgfplots con trig format=rad. 'polar': la variable es un ángulo en grados, y en la aplicación en radianes. */
export type Angles = 'deg' | 'rad' | 'polar'

/** Segunda variable de una superficie: su nombre en el código y en la aplicación. */
export type Second = [from: string, to: string]

/** `from` = nombre de la variable en el código; `to` = el de la aplicación. */
function conv(n: Pgf, from: string, to: string, mode: Angles, second?: Second): Code {
  const go = (m: Pgf): Code => conv(m, from, to, mode, second)
  const radians = mode === 'rad'
  /** En polares, un múltiplo del ángulo ya en radianes: 2*x, x/3, -x. */
  const turned = (m: Pgf): Code | null => {
    if (mode !== 'polar') return null
    if (m.t === 'var' && m.name === from) return { s: to, lvl: ATOM }
    if (m.t === 'neg') {
      const u = turned(m.a)
      return u && { s: `-${wrap(u, MUL)}`, lvl: ADD }
    }
    if (m.t !== 'bin') return null
    const u = m.op === '*' && m.a.t === 'num' ? turned(m.b) : m.op === '/' && m.b.t === 'num' ? turned(m.a) : null
    if (!u) return null
    return { s: m.op === '*' ? `${go(m.a).s}*${wrap(u, VAR)}` : `${wrap(u, MUL)}/${go(m.b).s}`, lvl: MUL }
  }
  switch (n.t) {
    case 'num':
      if (n.unit) throw new ParseFail(tr('Una función con medidas (cm, pt…) no se admite.'))
      return { s: /e/.test(String(n.v)) ? n.v.toFixed(12).replace(/\.?0+$/, '') : String(n.v), lvl: ATOM }
    case 'var':
      if (n.name === from && mode === 'polar') return { s: `${to}*180/pi`, lvl: MUL }
      if (n.name === from) return { s: to, lvl: ATOM }
      if (n.name === second?.[0]) return { s: second[1], lvl: ATOM }
      if (n.name === 'pi' || n.name === 'e') return { s: n.name, lvl: ATOM }
      throw new ParseFail(tr('No se conoce «{0}» en una expresión.', n.name))
    case 'neg':
      return { s: `-${wrap(go(n.a), MUL)}`, lvl: ADD }
    case 'if':
      return { s: `${wrap(go(n.c), OR)} ? ${wrap(go(n.a), OR)} : ${wrap(go(n.b), OR)}`, lvl: COND }
    case 'bin': {
      const [sym, lvl, left, right] = BIN[n.op]
      return { s: `${wrap(go(n.a), left)}${sym}${wrap(go(n.b), right)}`, lvl }
    }
    case 'call': {
      const [a, b] = n.args
      if (Object.hasOwn(DEG_IN, n.fn)) {
        // sin(deg(u)) = sin(u) en radianes; si el argumento está en grados, se pasa.
        const t = turned(a)
        const u = t ?? (radians ? go(a) : a.t === 'call' && a.fn === 'deg' ? go(a.args[0]) : toRad(go(a)))
        return call(DEG_IN[n.fn], [u])
      }
      if (n.fn === 'rad' && a.t === 'call' && DEG_OUT.has(a.fn) && !radians) return call(a.fn, a.args.map(go))
      if (DEG_OUT.has(n.fn)) {
        const c = call(n.fn, n.args.map(go))
        return radians ? c : { s: `${c.s}*180/pi`, lvl: MUL }
      }
      if (n.fn === 'rad') return turned(a) ?? toRad(go(a))
      if (n.fn === 'deg') return { s: `${wrap(go(a), MUL)}*180/pi`, lvl: MUL }
      if (n.fn === 'Mod') return call('mod', n.args.map(go))
      if (n.fn === 'pow' && b) return { s: `${wrap(go(a), ATOM)}^${wrap(go(b), ATOM)}`, lvl: POW }
      if (SAME.has(n.fn)) return call(n.fn, n.args.map(go))
      throw new ParseFail(tr('La función «{0}» no se admite.', n.fn))
    }
    default:
      throw new ParseFail(tr('Esta expresión no se admite.'))
  }
}

function toRad(c: Code): Code {
  return { s: `${wrap(c, MUL)}*pi/180`, lvl: MUL }
}

/** Expresión para la aplicación. Lanza ParseFail si usa algo que no se admite. */
export function pgfToMath(src: string, from = '', to = '', mode: Angles = 'deg', second?: Second): string {
  const s = conv(parsePgf(src), from, to, mode, second).s
  return checked(s, src, to, second?.[1])
}

function checked(s: string, src: string, to: string, other = ''): string {
  if (!compileExpr(s, to, other).ok) throw new ParseFail(tr('No se entiende la expresión «{0}».', src))
  return s
}

/** Un ángulo en grados → en radianes para la aplicación: 360 → "2*pi". */
export function degToMath(src: string, from = '', to = ''): string {
  const n = parsePgf(src)
  if (n.t === 'call' && n.fn === 'deg') return checked(conv(n.args[0], from, to, 'deg').s, src, to)
  if (from === '') {
    const v = constValue(conv(n, '', '', 'deg').s)
    for (const den of [1, 2, 3, 4, 6, 12]) {
      const k = v === null ? NaN : (v / 180) * den
      if (Math.abs(k - Math.round(k)) > 1e-6) continue
      const num = Math.round(k)
      if (num === 0) return '0'
      const top = Math.abs(num) === 1 ? (num < 0 ? '-pi' : 'pi') : `${num}*pi`
      return den === 1 ? top : `${top}/${den}`
    }
  }
  return checked(toRad(conv(n, from, to, 'deg')).s, src, to)
}
