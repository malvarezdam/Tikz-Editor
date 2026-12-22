// Analiza código TikZ/pgfplots (un documento, un tikzpicture u órdenes sueltas) y da su árbol. Nunca lanza: lo que no
// entiende queda como `raw`, con su motivo y su línea.
import type { AxisStmt, Opt, PathCmd, PathStmt, Picture, RawStmt, Stmt, TikzFile } from './ast'
import { readAxisCommand } from './axisparse'
import {
  clean,
  Cursor,
  groupEnd,
  lineAt,
  ParseFail,
  scanTop,
  splitTop,
  stripComments,
  substitute,
  unbrace
} from './lexer'
import { parseOpts, readOpts } from './optparse'
import { readNode, readOps } from './paths'
import { pgfValue } from './pgfmath'
import { tr } from '../../../shared/i18n'

const PATHS: ReadonlySet<string> = new Set<PathCmd>([
  'draw',
  'fill',
  'filldraw',
  'path',
  'node',
  'pic',
  'coordinate',
  'shade',
  'shadedraw',
  'clip',
  'pattern'
])
/** Órdenes con las que siempre empieza otra: si aparecen antes del `;`, es que falta. */
const STARTS = new Set([
  ...PATHS,
  'begin',
  'end',
  'foreach',
  'addplot',
  'addlegendentry',
  'tikzset',
  'ctikzset',
  'definecolor'
])
const AXES = new Set(['axis', 'semilogxaxis', 'semilogyaxis', 'loglogaxis', 'polaraxis'])
/** No cambian el dibujo: se saltan con sus argumentos. */
const IGNORED = new Set([
  'usetikzlibrary',
  'usepgfplotslibrary',
  'usepackage',
  'centering',
  'documentclass',
  'noindent',
  'par',
  'protect',
  'relax'
])
/** Copias de \foreach como máximo, entre todas. */
const MAX_COPIES = 2000

interface Ctx {
  macros: Map<string, string>
  /** Líneas que hay antes de este texto en el código original. */
  line: number
  inAxis: boolean
  copies: { n: number }
}

function commandAt(s: string, i: number): string {
  return s[i] === '\\' ? (/^\\([A-Za-z@]+)/.exec(s.slice(i, i + 60))?.[1] ?? '') : ''
}

/** Fin de la orden que empieza en `from`: tras su `;`, o antes de la orden siguiente si falta. */
function stmtEnd(s: string, from: number): number {
  const i = scanTop(s, from, (j) => s[j] === ';' || (j > from && STARTS.has(commandAt(s, j))))
  return s[i] === ';' ? i + 1 : i
}

/** Posición del `\end{env}` que cierra el entorno cuyo contenido empieza en `from`. */
function envEnd(s: string, env: string, from: number): number {
  const re = new RegExp(`\\\\(begin|end)\\s*\\{${env.replace('*', '\\*')}\\}`, 'g')
  re.lastIndex = from
  let depth = 1
  for (let m = re.exec(s); m; m = re.exec(s)) {
    depth += m[1] === 'begin' ? 1 : -1
    if (depth === 0) return m.index
  }
  throw new ParseFail(tr('Falta \\end{{0}}.', env))
}

/** Valores de una lista de \foreach: "1,2,...,5", "a,...,e", "0/a, 1/b". */
export function foreachList(src: string): string[] {
  const items = splitTop(src, ',').map((t) => clean(t))
  const out: string[] = []
  items.forEach((it, i) => {
    if (it !== '...') {
      out.push(it)
      return
    }
    const prev = out[out.length - 1]
    const last = items[i + 1]
    if (prev === undefined || last === undefined) throw new ParseFail(tr('No se entiende «...» en \\foreach.'))
    if (/^[A-Za-z]$/.test(prev) && /^[A-Za-z]$/.test(last)) {
      const step = prev <= last ? 1 : -1
      for (let k = prev.charCodeAt(0) + step; k !== last.charCodeAt(0) && out.length < MAX_COPIES; k += step)
        out.push(String.fromCharCode(k))
      return
    }
    const b = pgfValue(prev)
    const z = pgfValue(last)
    // El paso sale de los dos valores anteriores, si los hay escritos.
    const a = i >= 2 && items[i - 2] !== '...' ? pgfValue(out[out.length - 2]) : null
    if (!b || !z || b.unit || z.unit) throw new ParseFail(tr('No se entiende «...» en \\foreach.'))
    const step = a ? b.v - a.v : z.v >= b.v ? 1 : -1
    if (step === 0) throw new ParseFail(tr('No se entiende «...» en \\foreach.'))
    const steps = Math.floor((z.v - b.v) / step + 1e-6)
    if (steps > MAX_COPIES) throw new ParseFail(tr('El \\foreach tiene demasiadas repeticiones.'))
    // El último valor escrito lo añade la vuelta siguiente, si cae justo en la serie.
    const exact = Math.abs(b.v + steps * step - z.v) < 1e-6 * Math.max(1, Math.abs(step))
    for (let k = 1; k <= (exact ? steps - 1 : steps); k++) out.push(String(Number((b.v + k * step).toPrecision(10))))
    if (!exact) items[i + 1] = '...skip'
  })
  return out.filter((v) => v !== '...skip')
}

class BodyParser {
  readonly out: (Stmt | AxisStmt)[] = []
  private readonly c: Cursor
  private known = { i: 0, line: 1 }

  constructor(
    private readonly s: string,
    private readonly ctx: Ctx
  ) {
    this.c = new Cursor(s)
  }

  private base(from: number, to = this.c.i): { src: string; line: number } {
    return { src: clean(substitute(this.s.slice(from, to), this.ctx.macros)), line: this.lineOf(from) }
  }

  private lineOf(i: number): number {
    // Casi siempre se pregunta por posiciones cada vez mayores: se cuenta desde la última.
    const k = i >= this.known.i ? this.known : { i: 0, line: 1 }
    this.known = { i, line: lineAt(this.s, i, k.i, k.line) }
    return this.ctx.line + this.known.line
  }

  private raw(from: number, to: number, reason: string): void {
    this.c.i = Math.max(to, from + 1)
    const b = this.base(from)
    if (b.src !== '' && b.src !== ';') this.out.push({ kind: 'raw', reason, ...b } satisfies RawStmt)
  }

  /** Analiza otro trozo de código con el mismo contexto (macros aparte si `scoped`). */
  private sub(s: string, from: number, extra: Partial<Ctx> = {}): (Stmt | AxisStmt)[] {
    const ctx = { ...this.ctx, macros: new Map(this.ctx.macros), line: this.lineOf(from) - 1, ...extra }
    return new BodyParser(s, ctx).run()
  }

  /** Analiza solo la orden que empieza en `from`; devuelve dónde acaba. */
  single(from: number): number {
    this.c.i = from
    try {
      this.statement(from)
    } catch (e) {
      if (!(e instanceof ParseFail)) throw e
    }
    return this.c.i
  }

  run(): (Stmt | AxisStmt)[] {
    const { c, s } = this
    while (!c.end) {
      const from = c.i
      try {
        this.statement(from)
      } catch (e) {
        if (!(e instanceof ParseFail)) throw e
        let to = s.length
        try {
          to = c.i > from && commandAt(s, from) === 'begin' ? this.afterEnv(from) : stmtEnd(s, from)
        } catch {
          // Grupo sin cerrar: no se sabe dónde acaba, así que el resto queda entero sin interpretar.
        }
        this.raw(from, to, e.message)
      }
    }
    return this.out
  }

  private afterEnv(from: number): number {
    const c = new Cursor(this.s)
    c.i = from
    c.eatCommand()
    const env = clean(c.need('{', tr('el nombre del entorno')))
    const end = envEnd(this.s, env, c.i)
    return groupEnd(this.s, this.s.indexOf('{', end))
  }

  private statement(from: number): void {
    const { c, s } = this
    if (c.eat(';')) return
    if (c.peek() === '{') {
      // Un grupo suelto limita el alcance de lo que se define dentro, como un scope.
      const body = c.group('{')!
      this.out.push(...this.sub(body, from + 1))
      return
    }
    const cmd = c.eatCommand()
    if (cmd === '') {
      c.i = from
      const to = scanTop(s, from, (j) => s[j] === ';' || s[j] === '\\')
      this.raw(from, s[to] === ';' ? to + 1 : to, tr('Texto suelto.'))
      return
    }
    // Una macro del usuario que contiene órdenes enteras.
    const macro = this.ctx.macros.get(cmd)
    if (macro !== undefined) {
      const to = stmtEnd(s, c.i)
      this.out.push(...this.sub(macro + s.slice(c.i, to), from))
      c.i = to
      return
    }
    if (PATHS.has(cmd)) return this.path(cmd as PathCmd, from)
    if (cmd === 'begin') return this.environment(from)
    if (cmd === 'foreach') return this.foreach()
    if (IGNORED.has(cmd)) {
      while (c.group('[') !== null || c.group('{') !== null);
      return
    }
    if (this.define(cmd, from)) return
    if (this.ctx.inAxis && ['addplot', 'addlegendentry', 'legend'].includes(cmd)) {
      if (cmd === 'addplot') {
        const to = stmtEnd(s, from)
        const inner = new Cursor(substitute(s.slice(c.i, to), this.ctx.macros))
        const st = readAxisCommand(cmd, inner)!
        c.i = to
        this.out.push({ ...st, ...this.base(from) } as AxisStmt)
      } else {
        const st = readAxisCommand(cmd, c)!
        c.eat(';')
        this.out.push({ ...st, ...this.base(from) } as AxisStmt)
      }
      return
    }
    this.unknown(cmd, from)
  }

  private path(cmd: PathCmd, from: number): void {
    const to = stmtEnd(this.s, from)
    const inner = new Cursor(substitute(this.s.slice(this.c.i, to), this.ctx.macros))
    const st: Omit<PathStmt, 'src' | 'line'> = { kind: 'path', cmd, opts: [], ops: [] }
    if (cmd === 'node' || cmd === 'coordinate') st.ops.push({ op: 'node', node: readNode(inner, cmd === 'coordinate') })
    else if (cmd === 'pic') st.ops.push({ op: 'pic', node: readNode(inner, false) })
    else st.opts = readOpts(inner)
    st.ops.push(...readOps(inner))
    this.c.i = to
    this.out.push({ ...st, ...this.base(from) })
  }

  private environment(from: number): void {
    const { c, s } = this
    const env = clean(c.need('{', tr('el nombre del entorno')))
    const close = envEnd(s, env, c.i)
    const next = groupEnd(s, s.indexOf('{', close))
    const axis = AXES.has(env)
    if (!axis && env !== 'scope') throw new ParseFail(tr('El entorno {0} no se admite.', env))
    const opts = parseOpts(substitute(c.group('[') ?? '', this.ctx.macros))
    const at = c.i
    const body = this.sub(s.slice(at, close), at, { inAxis: axis || this.ctx.inAxis })
    c.i = next
    const b = this.base(from)
    if (axis) this.out.push({ kind: 'axis', env, opts, body: body as AxisStmt[], ...b })
    else this.out.push({ kind: 'scope', opts, body: body as Stmt[], ...b })
  }

  private foreach(): void {
    const { c, s } = this
    const vars: string[] = []
    while (c.peek() === '\\') {
      vars.push(c.eatCommand())
      if (!c.eat('/')) break
    }
    if (vars.length === 0) throw new ParseFail(tr('No se entiende este \\foreach.'))
    let count: { name: string; from: number } | null = null
    for (const o of readOpts(c)) {
      const m = o.key === 'count' ? /^\\([A-Za-z]+)(?:\s+from\s+(-?\d+))?$/.exec(o.value ?? '') : null
      if (!m) throw new ParseFail(tr('La opción «{0}» de \\foreach no se admite.', o.key))
      count = { name: m[1], from: Number(m[2] ?? 1) }
    }
    if (!c.eatWord('in')) throw new ParseFail(tr('Falta «in» en \\foreach.'))
    let list = c.group('{')
    if (list === null) list = this.ctx.macros.get(c.eatCommand()) ?? null
    if (list === null) throw new ParseFail(tr('Falta la lista de \\foreach.'))
    const values = foreachList(substitute(list, this.ctx.macros))

    c.skip()
    const at = c.i
    let body = c.group('{')
    if (body === null) {
      // Una sola orden; si es otro \foreach, también con su cuerpo.
      let k = at
      while (commandAt(s, k) === 'foreach') {
        k = scanTop(
          s,
          k + 1,
          (j) => s.startsWith('in', j) && /[\s\]}]/.test(s[j - 1]) && /[\s{\\]/.test(s[j + 2] ?? '')
        )
        const h = new Cursor(s)
        h.i = k + 2
        if (h.group('{') === null) h.eatCommand()
        k = h.skip().i
      }
      const to = s[k] === '{' ? groupEnd(s, k) : stmtEnd(s, k)
      body = s.slice(at, to)
      c.i = to
    }
    values.forEach((v, n) => {
      if (++this.ctx.copies.n > MAX_COPIES) throw new ParseFail(tr('Los \\foreach tienen demasiadas repeticiones.'))
      const parts = vars.length > 1 ? splitTop(v, '/') : [v]
      const macros = new Map(this.ctx.macros)
      // Si faltan valores ("1" para \x/\y), se repite el último, como en TikZ.
      vars.forEach((name, k) => macros.set(name, unbrace(parts[Math.min(k, parts.length - 1)])))
      if (count) macros.set(count.name, String(count.from + n))
      this.out.push(...this.sub(body, at, { macros }))
    })
  }

  /** Definiciones de macros, colores y estilos. Devuelve false si `cmd` no es una definición. */
  private define(cmd: string, from: number): boolean {
    const { c } = this
    const { macros } = this.ctx
    const arg = (what: string): string => substitute(c.need('{', what), macros)
    const push = (st: object): true => {
      c.eat(';')
      this.out.push({ ...st, ...this.base(from) } as Stmt)
      return true
    }
    /** Nombre de macro: `\r` o `{\r}`. */
    const macroName = (): string => {
      const g = c.group('{')
      const name = g === null ? c.eatCommand() : new Cursor(g).eatCommand()
      if (name === '') throw new ParseFail(tr('No se entiende esta definición (\\{0}).', cmd))
      return name
    }
    switch (cmd) {
      case 'def':
      case 'newcommand':
      case 'renewcommand': {
        c.eat('*')
        const name = macroName()
        if (c.peek() !== '{') throw new ParseFail(tr('Las macros con argumentos no se admiten.'))
        macros.set(name, clean(arg(tr('el valor de la macro'))))
        return true
      }
      case 'pgfmathsetmacro':
      case 'pgfmathtruncatemacro': {
        const name = macroName()
        const v = pgfValue(arg(tr('la expresión')))
        if (!v) throw new ParseFail(tr('No se puede calcular esta expresión.'))
        const n = cmd === 'pgfmathtruncatemacro' ? Math.trunc(v.v) : Number(v.v.toPrecision(10))
        macros.set(name, v.unit ? `${n}cm` : String(n))
        return true
      }
      case 'definecolor':
        return push({
          kind: 'color',
          name: clean(arg(tr('el nombre del color'))),
          model: clean(arg(tr('el modelo de color'))),
          spec: clean(arg(tr('el valor del color')))
        })
      case 'colorlet':
        return push({
          kind: 'color',
          name: clean(arg(tr('el nombre del color'))),
          model: null,
          spec: clean(arg(tr('el color')))
        })
      case 'tikzset':
        return push({ kind: 'set', target: 'tikz', opts: parseOpts(arg(tr('la lista de estilos'))) })
      case 'ctikzset': {
        const opts = parseOpts(arg(tr('la lista de ajustes'))).map((o) => ({ ...o, key: `circuitikz/${o.key}` }))
        return push({ kind: 'set', target: 'tikz', opts })
      }
      case 'pgfplotsset':
        return push({ kind: 'set', target: 'pgfplots', opts: parseOpts(arg(tr('la lista de estilos'))) })
      case 'tikzstyle': {
        const name = clean(arg(tr('el nombre del estilo')))
        const plus = c.eat('+')
        if (!c.eat('=')) throw new ParseFail(tr('No se entiende este \\tikzstyle.'))
        const value = clean(substitute(c.need('[', tr('el estilo')), macros))
        const opts: Opt[] = [{ key: `${name}/.${plus ? 'append style' : 'style'}`, value }]
        return push({ kind: 'set', target: 'tikz', opts })
      }
    }
    return false
  }

  /** Orden desconocida: con sus argumentos y, salvo que después empiece otra orden, hasta el `;`. */
  private unknown(cmd: string, from: number): void {
    const { c, s } = this
    while (c.group('[') !== null || c.group('{') !== null || c.group('(') !== null);
    const next = commandAt(s, c.skip().i)
    const to = c.end || next !== '' || c.peek() === '{' ? c.i : stmtEnd(s, c.i)
    this.raw(from, s[to] === ';' ? to + 1 : to, tr('La orden \\{0} no se admite.', cmd))
  }
}

function newCtx(line = 0): Ctx {
  return { macros: new Map(), line, inAxis: false, copies: { n: 0 } }
}

/** Definiciones que hay en el texto de antes de la figura; el resto de ese texto no importa. */
function preamble(s: string, ctx: Ctx): Stmt[] {
  const out: Stmt[] = []
  const re =
    /\\(definecolor|colorlet|tikzset|ctikzset|pgfplotsset|tikzstyle|newcommand|renewcommand|def|pgfmathsetmacro|pgfmathtruncatemacro)(?![A-Za-z@])/g
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const p = new BodyParser(s, ctx)
    const used = p.single(m.index)
    out.push(...(p.out as Stmt[]).filter((st) => st.kind !== 'raw'))
    re.lastIndex = Math.max(used, re.lastIndex)
  }
  return out
}

/** Analiza el código completo. */
export function parseTikz(code: string): TikzFile {
  const s = stripComments(code.replace(/\r\n?/g, '\n'))
  const ctx = newCtx()
  const pictures: Picture[] = []
  const open = /\\begin\s*\{(tikzpicture|circuitikz)\}/g
  const m = open.exec(s)
  if (!m) {
    // Órdenes sueltas, sin entorno.
    const body = new BodyParser(s, ctx).run() as Stmt[]
    return { preamble: [], pictures: body.length > 0 ? [{ opts: [], body }] : [] }
  }
  const pre = preamble(s.slice(0, m.index), ctx)
  for (let k: RegExpExecArray | null = m; k; k = open.exec(s)) {
    const c = new Cursor(s)
    c.i = k.index + k[0].length
    let opts: Opt[] = []
    let end = s.length
    try {
      opts = parseOpts(substitute(c.group('[') ?? '', ctx.macros))
      end = envEnd(s, k[1], c.i)
    } catch (e) {
      // Sin \end{tikzpicture}: vale lo que haya.
      if (!(e instanceof ParseFail)) throw e
    }
    const line = lineAt(s, c.i) - 1
    const body = new BodyParser(s.slice(c.i, end), { ...ctx, macros: new Map(ctx.macros), line }).run() as Stmt[]
    pictures.push({ opts, body })
    open.lastIndex = end
  }
  return { preamble: pre, pictures }
}

/** Todo lo que ha quedado sin entender, también dentro de scopes y ejes. */
export function rawStmts(body: (Stmt | AxisStmt)[]): RawStmt[] {
  return body.flatMap((s) => (s.kind === 'raw' ? [s] : s.kind === 'scope' || s.kind === 'axis' ? rawStmts(s.body) : []))
}
