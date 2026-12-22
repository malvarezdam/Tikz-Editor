import { tr } from '../../../shared/i18n'

// Lectura de código TeX carácter a carácter: espacios, comentarios, grupos y comandos.

/** Algo que no se admite o está mal escrito. El mensaje, en español, es para el usuario. */
export class ParseFail extends Error {}

/** Un comentario se come también su salto de línea: queda esta marca, para no perder la cuenta de líneas. */
const EATEN = '\u0001'

/** Quita los comentarios (`%` sin barra delante) como hace TeX: con el salto de línea y la sangría siguiente. */
export function stripComments(src: string): string {
  let out = ''
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\') {
      out += src.slice(i, i + 2)
      i += 2
    } else if (ch === '%') {
      while (i < src.length && src[i] !== '\n') i++
      if (i < src.length) {
        out += EATEN
        i++
        while (src[i] === ' ' || src[i] === '\t') i++
      }
    } else {
      out += ch
      i++
    }
  }
  return out
}

/** Texto definitivo de un trozo de código: sin marcas internas ni espacios en los extremos. */
export function clean(s: string): string {
  return s.replaceAll(EATEN, '').trim()
}

const OPEN: Record<string, string> = { '{': '}', '[': ']', '(': ')' }

/** Posición siguiente al grupo que empieza en `i` ({…}, […] o (…)). Dentro de {…} solo cuentan las llaves. */
export function groupEnd(s: string, i: number): number {
  const close = OPEN[s[i]]
  let j = i + 1
  while (j < s.length) {
    const ch = s[j]
    if (ch === '\\') j += 2
    else if (ch === close) return j + 1
    else if (ch === '{' || (close !== '}' && (ch === '[' || ch === '('))) j = groupEnd(s, j)
    else if (ch === '}') throw new ParseFail(tr('Falta cerrar «{0}».', s[i]))
    else j++
  }
  throw new ParseFail(tr('Falta cerrar «{0}».', s[i]))
}

/**
 * Recorre `s` fuera de todo grupo; `at(i)` devuelve true para parar ahí. Devuelve dónde paró, o s.length.
 * Un cierre suelto se salta.
 */
export function scanTop(s: string, start: number, at: (i: number) => boolean): number {
  let i = start
  while (i < s.length) {
    if (at(i)) return i
    if (s[i] === '\\') i += 2
    else if (OPEN[s[i]]) i = groupEnd(s, i)
    else i++
  }
  return s.length
}

/** Parte `s` por `sep` fuera de grupos. */
export function splitTop(s: string, sep: string): string[] {
  const out: string[] = []
  let from = 0
  for (;;) {
    const i = scanTop(s, from, (j) => s.startsWith(sep, j))
    out.push(s.slice(from, i))
    if (i >= s.length) return out
    from = i + sep.length
  }
}

/** Sin las llaves que envuelven todo el texto: "{a}" → "a"; "{a}{b}" se queda igual. */
export function unbrace(s: string): string {
  const t = s.trim()
  return t.startsWith('{') && groupEnd(t, 0) === t.length ? t.slice(1, -1).trim() : t
}

/** Cursor sobre un texto ya sin comentarios. */
export class Cursor {
  i = 0
  constructor(readonly s: string) {}

  skip(): this {
    while (this.i < this.s.length && /[\s\u0001]/.test(this.s[this.i])) this.i++
    return this
  }

  /** ¿Se acabó el texto? (salta espacios) */
  get end(): boolean {
    return this.skip().i >= this.s.length
  }

  /** Carácter siguiente que no es espacio, o ''. */
  peek(): string {
    return this.skip().s[this.i] ?? ''
  }

  looking(text: string): boolean {
    this.skip()
    return this.s.startsWith(text, this.i)
  }

  eat(text: string): boolean {
    if (!this.looking(text)) return false
    this.i += text.length
    return true
  }

  /** Palabra siguiente (solo letras), sin avanzar. */
  peekWord(): string {
    this.skip()
    return /^[A-Za-z]+/.exec(this.s.slice(this.i, this.i + 40))?.[0] ?? ''
  }

  eatWord(word: string): boolean {
    if (this.peekWord() !== word) return false
    this.i += word.length
    return true
  }

  /** Comando siguiente sin la barra ("draw"), sin avanzar. '' si no hay. */
  peekCommand(): string {
    this.skip()
    return /^\\([A-Za-z@]+|.)/.exec(this.s.slice(this.i, this.i + 60))?.[1] ?? ''
  }

  eatCommand(): string {
    const c = this.peekCommand()
    if (c !== '') this.i += c.length + 1
    return c
  }

  /** Contenido del grupo que empieza con `open`, o null si lo siguiente es otra cosa. */
  group(open: '{' | '[' | '('): string | null {
    if (this.peek() !== open) return null
    const from = this.i
    this.i = groupEnd(this.s, from)
    return this.s.slice(from + 1, this.i - 1)
  }

  need(open: '{' | '[' | '(', what: string): string {
    const g = this.group(open)
    if (g === null) throw new ParseFail(tr('Falta {0}.', what))
    return g
  }

  /** Principio de lo que queda, para los mensajes de error. */
  rest(): string {
    const t = clean(this.s.slice(this.i))
    return t.length > 20 ? `${t.slice(0, 20)}…` : t
  }
}

/** Línea (desde 1) de la posición `i`. Se puede seguir contando desde una posición anterior ya conocida. */
export function lineAt(s: string, i: number, from = 0, line = 1): number {
  let n = line
  for (let j = from; j < i; j++) if (s[j] === '\n' || s[j] === EATEN) n++
  return n
}

/** Sustituye comandos sin argumentos por su valor (`\r` → `2`), sin tocar otros más largos (`\rho`). */
export function substitute(s: string, macros: ReadonlyMap<string, string>): string {
  if (macros.size === 0 || !s.includes('\\')) return s
  return s.replace(/\\([A-Za-z@]+|[^A-Za-z@])/g, (all, name: string) => macros.get(name) ?? all)
}
