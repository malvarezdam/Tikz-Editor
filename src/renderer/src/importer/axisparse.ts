// Contenido de un entorno axis de pgfplots.
import type { AxisData, AxisStmt } from './ast'
import { clean, Cursor, ParseFail, splitTop, unbrace } from './lexer'
import { parseOpts, readOpts } from './optparse'
import { readNode } from './paths'
import { tr } from '../../../shared/i18n'

/** `(0,1) (2,3)` → celdas de cada punto. */
function readCoords(src: string): string[][] {
  const c = new Cursor(src)
  const pts: string[][] = []
  while (!c.end) {
    const g = c.group('(')
    if (g === null) throw new ParseFail(tr('No se entiende «{0}» en la lista de puntos.', c.rest()))
    pts.push(splitTop(clean(g), ',').map(unbrace))
    if (/^[+-]/.test(c.peek())) throw new ParseFail(tr('Las barras de error no se admiten.'))
    c.group('[')
  }
  return pts
}

function readTable(c: Cursor): AxisData {
  const opts = readOpts(c)
  const body = c.need('{', tr('el contenido de la tabla'))
  const sep = opts.find((o) => o.key === 'col sep')?.value
  const row = opts.find((o) => o.key === 'row sep')?.value
  const lines = row?.startsWith('\\\\') ? body.split('\\\\') : body.split(/[\n\u0001]/)
  const cells = (l: string): string[] =>
    (sep === 'comma'
      ? l.split(',')
      : sep === 'semicolon'
        ? l.split(';')
        : sep === '&'
          ? l.split('&')
          : l.split(/\s+/)
    ).map(clean)
  const rows = lines
    .map(clean)
    .filter((l) => l !== '')
    .map(cells)
  if (rows.length === 1 && rows[0].length === 1)
    throw new ParseFail(tr('Las tablas leídas de otro archivo no se admiten.'))
  return { kind: 'table', opts, rows }
}

function readData(c: Cursor): AxisData {
  if (c.eatWord('coordinates')) return { kind: 'coords', pts: readCoords(c.need('{', tr('la lista de puntos'))) }
  if (c.eatWord('table')) return readTable(c)
  if (c.eatWord('fill')) {
    if (!c.eatWord('between')) throw new ParseFail(tr('No se entiende «fill {0}».', c.rest()))
    return { kind: 'fill', opts: readOpts(c) }
  }
  c.eatWord('expression')
  if (c.peek() === '[') throw new ParseFail(tr('Estas opciones de \\addplot no se admiten.'))
  const e = c.group('{')
  if (e !== null) return { kind: 'expr', y: clean(e) }
  const g = c.group('(')
  if (g === null) throw new ParseFail(tr('Este tipo de gráfico no se admite: «{0}».', c.rest()))
  const parts = splitTop(clean(g), ',').map(unbrace)
  if (parts.length < 2 || parts.length > 3) throw new ParseFail(tr('Una curva necesita dos o tres expresiones.'))
  return { kind: 'param', x: parts[0], y: parts[1], z: parts[2] ?? null }
}

/** Orden de unos ejes que no es de dibujo normal, o null si `cmd` no es de pgfplots. `c` va tras el comando. */
export function readAxisCommand(cmd: string, c: Cursor): Omit<AxisStmt, 'src' | 'line'> | null {
  if (cmd === 'addlegendentry') {
    readOpts(c)
    return { kind: 'legend', all: false, texts: [clean(c.need('{', tr('el texto de la leyenda')))] } as AxisStmt
  }
  if (cmd === 'legend') {
    const body = c.need('{', tr('los textos de la leyenda'))
    // Se separan por comas o por \\.
    const texts = /\\\\/.test(body) ? body.split('\\\\') : splitTop(body, ',')
    return { kind: 'legend', all: true, texts: texts.map((t) => clean(unbrace(t))).filter((t) => t !== '') } as AxisStmt
  }
  if (cmd !== 'addplot') return null
  const three = c.eat('3')
  const plus = c.eat('+')
  const g = c.group('[')
  const data = readData(c)
  const nodes = []
  let closed = false
  while (!c.end && !c.eat(';')) {
    if (c.peekCommand() === 'closedcycle') {
      c.eatCommand()
      closed = true
    } else if (c.eatWord('node')) nodes.push(readNode(c, false))
    else throw new ParseFail(tr('No se entiende «{0}» tras el gráfico.', c.rest()))
  }
  return { kind: 'plot', three, plus, opts: g === null ? null : parseOpts(g), data, closed, nodes } as AxisStmt
}
