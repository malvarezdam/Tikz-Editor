// Expresiones matemáticas del usuario: mathjs solo las analiza; la evaluación (números reales) es propia, con la
// lista de funciones que también existen en TikZ. Ángulos en radianes.
import { create, parseDependencies, type MathNode } from 'mathjs'
import { tr } from '../../../shared/i18n'

const { parse } = create({ parseDependencies })

/** Expresión ya comprobada. `f` da NaN o ±Infinity donde no está definida. */
export interface Expr {
  node: MathNode
  /** `w` = segunda variable, en las funciones de dos. */
  f: (v: number, w?: number) => number
}

export type ExprResult = { ok: true; expr: Expr } | { ok: false; error: string }

type Fn = (v: number, w: number) => number

/** Valor absoluto más grande que ha aparecido en un cálculo intermedio desde el último `resetPeak`. */
let peak = 0
export function resetPeak(): void {
  peak = 0
}
export function getPeak(): number {
  return peak
}
function note(v: number): number {
  const a = Math.abs(v)
  if (a > peak) peak = a
  return v
}

/** Radianes → el valor en grados también cuenta como intermedio (TikZ calcula deg(u)). */
function rad(v: number): number {
  note((v * 180) / Math.PI)
  return v
}

/** Nombres admitidos además de los oficiales: español y otras formas frecuentes. */
const ALIASES: Record<string, string> = {
  sen: 'sin',
  tg: 'tan',
  arcsin: 'asin',
  arcsen: 'asin',
  arccos: 'acos',
  arctan: 'atan',
  arctg: 'atan',
  senh: 'sinh',
  tgh: 'tanh',
  raiz: 'sqrt',
  lg: 'log10'
}

/** Función admitida: número de argumentos ([mínimo, máximo]) y cálculo. */
interface FnDef {
  args: [number, number]
  f: (...a: number[]) => number
}

export const FUNCTIONS: Record<string, FnDef> = {
  sin: { args: [1, 1], f: (u) => Math.sin(rad(u)) },
  cos: { args: [1, 1], f: (u) => Math.cos(rad(u)) },
  tan: { args: [1, 1], f: (u) => Math.tan(rad(u)) },
  sec: { args: [1, 1], f: (u) => 1 / Math.cos(rad(u)) },
  csc: { args: [1, 1], f: (u) => 1 / Math.sin(rad(u)) },
  cot: { args: [1, 1], f: (u) => 1 / Math.tan(rad(u)) },
  asin: { args: [1, 1], f: Math.asin },
  acos: { args: [1, 1], f: Math.acos },
  atan: { args: [1, 1], f: Math.atan },
  atan2: { args: [2, 2], f: Math.atan2 },
  sinh: { args: [1, 1], f: (u) => (note(Math.exp(Math.abs(u))), Math.sinh(u)) },
  cosh: { args: [1, 1], f: (u) => (note(Math.exp(Math.abs(u))), Math.cosh(u)) },
  tanh: { args: [1, 1], f: (u) => (note(Math.exp(Math.abs(u))), Math.tanh(u)) },
  exp: { args: [1, 1], f: Math.exp },
  ln: { args: [1, 1], f: Math.log },
  log10: { args: [1, 1], f: Math.log10 },
  log2: { args: [1, 1], f: Math.log2 },
  sqrt: { args: [1, 1], f: Math.sqrt },
  cbrt: { args: [1, 1], f: Math.cbrt },
  abs: { args: [1, 1], f: Math.abs },
  sign: { args: [1, 1], f: Math.sign },
  floor: { args: [1, 1], f: Math.floor },
  ceil: { args: [1, 1], f: Math.ceil },
  round: { args: [1, 1], f: (u) => Math.sign(u) * Math.round(Math.abs(u)) },
  min: { args: [2, 9], f: Math.min },
  max: { args: [2, 9], f: Math.max },
  mod: { args: [2, 2], f: (a, b) => a - b * Math.floor(a / b) }
}

export const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E }

/** Operadores de mathjs (`fn` del nodo) admitidos. Las comparaciones valen 1 o 0, como en TikZ. */
const OPERATORS: Record<string, (...a: number[]) => number> = {
  add: (a, b) => a + b,
  subtract: (a, b) => a - b,
  multiply: (a, b) => a * b,
  divide: (a, b) => a / b,
  pow: (a, b) => a ** b,
  unaryMinus: (a) => -a,
  unaryPlus: (a) => a,
  smaller: (a, b) => (a < b ? 1 : 0),
  larger: (a, b) => (a > b ? 1 : 0),
  smallerEq: (a, b) => (a <= b ? 1 : 0),
  largerEq: (a, b) => (a >= b ? 1 : 0),
  equal: (a, b) => (a === b ? 1 : 0),
  unequal: (a, b) => (a !== b ? 1 : 0),
  and: (a, b) => (a !== 0 && b !== 0 ? 1 : 0),
  or: (a, b) => (a !== 0 || b !== 0 ? 1 : 0)
}

/** Nodo de mathjs visto sin sus tipos genéricos: solo los campos que se usan aquí y en toTikz. */
export interface RawNode {
  type: string
  value?: unknown
  name?: string
  fn?: unknown
  args?: RawNode[]
  content?: RawNode
  condition?: RawNode
  trueExpr?: RawNode
  falseExpr?: RawNode
}

/** Nombre de la función de un FunctionNode, ya sin alias (sen → sin). */
export function fnName(n: RawNode): string {
  const name = n.name ?? ''
  return ALIASES[name] ?? name
}

class ExprError extends Error {}

/** `other`: segunda variable (funciones de dos variables), o ''. */
function build(n: RawNode, variable: string, other: string): Fn {
  switch (n.type) {
    case 'ParenthesisNode':
      return build(n.content!, variable, other)
    case 'ConstantNode': {
      const c = n.value
      if (typeof c !== 'number') throw new ExprError(tr('Solo se admiten números.'))
      return () => note(c)
    }
    case 'SymbolNode': {
      const name = n.name!
      if (name === variable) return (v) => note(v)
      if (other !== '' && name === other) return (_, w) => note(w)
      if (name in CONSTANTS) return () => CONSTANTS[name]
      if (name in FUNCTIONS || name in ALIASES) throw new ExprError(tr('Falta el argumento: {0}(…).', name))
      throw new ExprError(
        variable === ''
          ? tr('Aquí solo valen números y pi (no "{0}").', name)
          : other === ''
            ? tr('"{0}" no se conoce; la variable es {1}.', name, variable)
            : tr('"{0}" no se conoce; las variables son {1} e {2}.', name, variable, other)
      )
    }
    case 'OperatorNode': {
      const op = OPERATORS[n.fn as string]
      if (!op) throw new ExprError(tr('Operación no admitida.'))
      const a = n.args!.map((x) => build(x, variable, other))
      if (a.length === 1) return (v, w) => op(a[0](v, w))
      return (v, w) => note(op(a[0](v, w), a[1](v, w)))
    }
    case 'FunctionNode': {
      const name = fnName(n)
      if (name === 'log') throw new ExprError(tr('Escribe ln (natural) o log10 (decimal).'))
      if (name === variable || (other !== '' && name === other) || name in CONSTANTS)
        throw new ExprError(tr('Falta un * después de {0}.', name))
      const def = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined
      if (!def) throw new ExprError(tr('La función "{0}" no se conoce.', name))
      const a = n.args!.map((x) => build(x, variable, other))
      if (a.length < def.args[0] || a.length > def.args[1])
        throw new ExprError(tr('Número de argumentos de {0} incorrecto.', name))
      return (v, w) => note(def.f(...a.map((g) => g(v, w))))
    }
    case 'ConditionalNode': {
      const c = build(n.condition!, variable, other)
      const t = build(n.trueExpr!, variable, other)
      const f = build(n.falseExpr!, variable, other)
      return (v, w) => (c(v, w) !== 0 ? t(v, w) : f(v, w))
    }
    default:
      throw new ExprError(tr('Expresión no admitida.'))
  }
}

const cache = new Map<string, ExprResult>()

/**
 * Analiza `src` con la variable `variable` ('' = expresión constante, p. ej. "2*pi"). Nunca lanza: los errores
 * vienen en español, listos para mostrar. Admite `**`, π y "sen", "tg", "arctan"…
 */
export function compileExpr(src: string, variable: string, other = ''): ExprResult {
  const key = `${variable},${other}|${src}`
  const hit = cache.get(key)
  if (hit) return hit
  const res = compileNew(src, variable, other)
  if (cache.size > 500) cache.clear()
  cache.set(key, res)
  return res
}

function compileNew(src: string, variable: string, other: string): ExprResult {
  const text = src.replaceAll('**', '^').replaceAll('π', 'pi').trim()
  if (text === '') return { ok: false, error: tr('Escribe una expresión.') }
  let node: MathNode
  try {
    node = parse(text)
  } catch {
    return { ok: false, error: tr('La expresión está incompleta o mal escrita.') }
  }
  try {
    const f = build(node as unknown as RawNode, variable, other)
    return { ok: true, expr: { node, f: (v, w = NaN) => f(v, w) } }
  } catch (e) {
    if (e instanceof ExprError) return { ok: false, error: e.message }
    throw e
  }
}

/** Valor de una expresión constante ("-pi", "2*pi", "0.5"), o null si no es válida o no es finita. */
export function constValue(src: string): number | null {
  const r = compileExpr(src, '')
  if (!r.ok) return null
  const v = r.expr.f(0)
  return Number.isFinite(v) ? v : null
}

/** Cambia el nombre de la variable en el texto de una expresión ("2x + max(x, 1)" → "2t + max(t, 1)"). */
export function renameVar(src: string, from: string, to: string): string {
  return src.replace(new RegExp(`(?<![A-Za-z_])${from}(?![A-Za-z0-9_])`, 'g'), to)
}
