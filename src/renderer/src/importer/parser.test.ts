import { describe, expect, it } from 'vitest'
import * as d from '@/model/defaults'
import type { Element } from '@/model/types'
import { exportTikz } from '@/tikz/export'
import type { AxisStmt, PathStmt, Stmt } from './ast'
import { foreachList, parseTikz, rawStmts } from './parser'

const body = (code: string): Stmt[] => parseTikz(code).pictures[0]?.body ?? []
const path = (code: string): PathStmt => {
  const b = body(code)
  expect(b.map((s) => (s.kind === 'raw' ? s.reason : s.kind))).toEqual(['path'])
  return b[0] as PathStmt
}
const axis = (code: string): AxisStmt[] => {
  const s = body(`\\begin{axis}[xmin=0]${code}\\end{axis}`)[0]
  if (s.kind !== 'axis') throw new Error(s.kind)
  return s.body
}

describe('caminos', () => {
  it('coordenadas de todas las clases', () => {
    const p = path(
      '\\draw (1,-2) -- (30:2) -- ++(1cm,0) -- +(0,{sin(30)}) -- (a) -- (b.north east) -- (a |- b) -- ($(a)!0.5!(b)$);'
    )
    expect(p.ops.map((o) => 'to' in o && o.to)).toMatchObject([
      { kind: 'xy', x: '1', y: '-2', rel: '' },
      { kind: 'polar', angle: '30', radius: '2' },
      { kind: 'xy', x: '1cm', y: '0', rel: '++' },
      { kind: 'xy', x: '0', y: 'sin(30)', rel: '+' },
      { kind: 'name', name: 'a', anchor: null },
      { kind: 'name', name: 'b', anchor: 'north east' },
      { kind: 'perp', x: { name: 'a' }, y: { name: 'b' } },
      { kind: 'calc', src: '(a)!0.5!(b)' }
    ])
  })

  it('operaciones', () => {
    const p = path(
      '\\filldraw[red, thick] (0,0) rectangle (1,1) (2,2) circle (1.5pt) (0,0) ellipse (2 and 1) circle[radius=2] ' +
        '(1,0) arc (0:90:1) arc[start angle=0, end angle=9, radius=1] .. controls (1,1) and (2,2) .. (3,0) ' +
        '(0,0) grid[step=2] (4,4) (a) to[bend left] node[above] {x, y;} (b) -| (1,1) |- cycle;'
    )
    expect(p.cmd).toBe('filldraw')
    expect(p.opts.map((o) => o.key)).toEqual(['red', 'thick'])
    expect(p.ops.map((o) => o.op).join(' ')).toBe(
      'move rect move circle move circle circle move arc arc curve move grid move to line cycle'
    )
    expect(p.ops[5]).toMatchObject({ rx: '2', ry: '1' })
    expect(p.ops[8]).toMatchObject({ start: '0', end: '90', rx: '1', ry: '1' })
    expect(p.ops[14]).toMatchObject({ opts: [{ key: 'bend left' }], nodes: [{ text: 'x, y;' }] })
  })

  it('nodos y coordenadas con nombre', () => {
    const p = path('\\node[draw, circle] (n1) at (1,2) {$\\frac{a}{b}$};')
    expect(p.ops).toMatchObject([{ op: 'node', node: { name: 'n1', at: { x: '1', y: '2' }, text: '$\\frac{a}{b}$' } }])
    expect(path('\\coordinate (A) at (0,1);').ops).toMatchObject([{ node: { name: 'A', text: null } }])
    expect(path('\\path (0,0) coordinate (O) -- node[pos=.5] {m} (1,1);').ops).toHaveLength(3)
  })

  it('plot de función y de puntos', () => {
    const p = path('\\draw[domain=0:2] plot (\\x,{sin(\\x r)}) plot[smooth] coordinates {(0,0) (1,1)};')
    expect(p.ops).toMatchObject([
      { op: 'plot', data: { kind: 'expr', x: '\\x', y: 'sin(\\x r)' } },
      { op: 'plot', opts: [{ key: 'smooth' }], data: { kind: 'coords', pts: [{ x: '0' }, { x: '1' }] } }
    ])
  })
})

describe('órdenes y entornos', () => {
  it('documento entero: definiciones de antes de la figura, opciones y scope', () => {
    const f = parseTikz(`\\documentclass{article}
\\usetikzlibrary{calc} \\definecolor{mio}{HTML}{FF0000}
\\tikzset{s/.style={draw}} \\newcommand{\\R}{2}
\\begin{document} Texto (que no importa; \\emph{nada}.
\\begin{tikzpicture}[scale=\\R]
  \\begin{scope}[shift={(1,0)}]
    \\draw (0,0) -- (\\R,0);
  \\end{scope}
\\end{tikzpicture}
\\begin{tikzpicture}\\fill (0,0) circle (1);\\end{tikzpicture}
\\end{document}`)
    expect(f.preamble).toMatchObject([
      { kind: 'color', name: 'mio', model: 'HTML', spec: 'FF0000' },
      { kind: 'set', opts: [{ key: 's/.style', value: 'draw' }] }
    ])
    expect(f.pictures).toHaveLength(2)
    expect(f.pictures[0].opts).toEqual([{ key: 'scale', value: '2' }])
    expect(f.pictures[0].body).toMatchObject([
      { kind: 'scope', line: 6, body: [{ kind: 'path', line: 7, src: '\\draw (0,0) -- (2,0);' }] }
    ])
  })

  it('foreach: listas con puntos, varias variables, anidados y count', () => {
    expect(foreachList('1,...,4')).toEqual(['1', '2', '3', '4'])
    expect(foreachList('0,0.5,...,2')).toEqual(['0', '0.5', '1', '1.5', '2'])
    expect(foreachList('0,2,...,5')).toEqual(['0', '2', '4'])
    expect(foreachList('3,...,1')).toEqual(['3', '2', '1'])
    expect(foreachList('a,...,d')).toEqual(['a', 'b', 'c', 'd'])
    expect(foreachList('1,...,3,7')).toEqual(['1', '2', '3', '7'])
    const src = (code: string): string[] => body(code).map((s) => s.src)
    expect(src('\\foreach \\x/\\t in {1/a, 2/b} \\node at (\\x,0) {\\t};')).toEqual([
      '\\node at (1,0) {a};',
      '\\node at (2,0) {b};'
    ])
    expect(src('\\foreach \\x in {1,2} \\foreach \\y in {1,2} { \\fill (\\x,\\y) circle (1pt); }')).toHaveLength(4)
    expect(src('\\foreach \\c [count=\\i] in {red,blue} { \\draw[\\c] (0,\\i) -- (1,\\i); }')[1]).toBe(
      '\\draw[blue] (0,2) -- (1,2);'
    )
  })

  it('macros calculadas', () => {
    expect(body('\\pgfmathsetmacro{\\a}{2*3} \\def\\b{1} \\draw (\\a,\\b) -- (0,0);')[0].src).toBe(
      '\\draw (6,1) -- (0,0);'
    )
  })

  it('lo que no entiende queda como raw, sin afectar a lo demás', () => {
    const b = body(`\\draw (0,0) -- (1,1);
\\draw (0,0) parabola (1,1); % comentario
\\pic at (0,0) {angle};
\\begin{raro} \\draw (0,0); \\end{raro}
\\draw (0,0) -- (2,2)
\\fill (1,1) circle (1);`)
    expect(b.map((s) => s.kind)).toEqual(['path', 'raw', 'path', 'raw', 'path', 'path'])
    expect(b[1]).toMatchObject({
      line: 2,
      src: '\\draw (0,0) parabola (1,1);',
      reason: 'No se admiten parábolas (parabola).'
    })
    expect(body('\\draw (intersection of 1,0--1,1 and 0,0--2,1);')[0]).toMatchObject({
      reason: 'Las intersecciones no se admiten.'
    })
    expect(b[3].src).toBe('\\begin{raro} \\draw (0,0); \\end{raro}')
    expect(rawStmts(b)).toHaveLength(2)
  })

  it('nunca lanza ni se cuelga con código roto o cortado', () => {
    const code = exportTikz({ ...d.emptyDoc(), elements: everything() })
    for (let i = 0; i < code.length; i += 3) expect(() => parseTikz(code.slice(0, i))).not.toThrow()
    for (const s of ['', '}', '{', ']', '\\', '\\draw', '\\foreach', '\\begin', '\\begin{axis}', ';;', '$', '\\end{x}'])
      expect(() => parseTikz(s)).not.toThrow()
  })
})

describe('ejes', () => {
  it('gráficos de todas las clases y leyendas', () => {
    const b = axis(`\\addplot[blue, domain=0:1] {x^2};
      \\addplot+[red] coordinates {(0,1) (2,3)};
      \\addplot ({cos(deg(x))}, {sin(deg(x))});
      \\addplot table[x=a, col sep=comma] {
        a,b
        1,2
      } \\closedcycle;
      \\addplot3[surf] {x*y};
      \\addlegendentry{$x^2$, uno}
      \\legend{a, {b, c}}
      \\draw (axis cs:0,1) -- (1,1);`)
    expect(b.map((s) => s.kind)).toEqual(['plot', 'plot', 'plot', 'plot', 'plot', 'legend', 'legend', 'path'])
    expect(b).toMatchObject([
      { opts: [{ key: 'blue' }, { value: '0:1' }], data: { kind: 'expr', y: 'x^2' }, three: false },
      {
        plus: true,
        data: {
          pts: [
            ['0', '1'],
            ['2', '3']
          ]
        }
      },
      { opts: null, data: { kind: 'param', x: 'cos(deg(x))', y: 'sin(deg(x))' } },
      {
        data: {
          rows: [
            ['a', 'b'],
            ['1', '2']
          ]
        },
        closed: true
      },
      { three: true },
      { all: false, texts: ['$x^2$, uno'] },
      { all: true, texts: ['a', 'b, c'] },
      { ops: [{ to: { kind: 'cs', system: 'axis', src: '0,1' } }, {}] }
    ])
  })
})

function everything(): Element[] {
  const P = { x: 0, y: 0 }
  const Q = { x: 3, y: 1 }
  const st = (o: object): typeof d.DEFAULT_STYLE => ({ ...d.DEFAULT_STYLE, ...o })
  const a = { ...d.makeRect(P, 2, 1), text: 'a; b, $\\{x\\}$ 5%', rotate: 20, style: st({ fill: '#123456' }) }
  const b = { ...d.makeEllipse(Q, 1, 1), text: 'dos\nlíneas' }
  const ax = d.makeAxis(P, 6, 4)
  ax.title = 'Título, [m]'
  ax.plots = [
    { ...d.makePlot('y', 0), exprY: 'sin(x)/x', legend: '$\\frac{a}{b}$' },
    d.makePlot('data', 1),
    d.makePlot('param', 2)
  ]
  return [
    a,
    b,
    d.makeRect(Q, 1, 1),
    { ...d.makeText(P, 'Hola'), fontSize: 'Large' },
    { ...d.makeLine([P, Q, { x: 1, y: 5 }], true), text: 'n' },
    { ...d.makeCurve(P, Q), style: st({ arrowStart: 'bar', arrowEnd: 'stealth', dash: 'dashed' }) },
    ...(['straight', 'hv', 'vh', 'bend left', 'bend right'] as const).map((route) => ({
      ...d.makeConnector(a.id, b.id),
      route
    })),
    d.makeArc(P, 1),
    { ...d.makeArc(P, 1), sector: true },
    { ...d.makeDot(P), text: '$P$' },
    d.makeGrid(P, 4, 3),
    { ...d.makeFunc(P), exprY: 'exp(-x)*sin(x)' },
    { ...d.makeFunc(P), mode: 'param', exprX: 'cos(t)', exprY: 'sin(t)' },
    ax
  ]
}

it('entiende todo lo que exporta la app', () => {
  const f = parseTikz(exportTikz({ ...d.emptyDoc(), elements: everything() }))
  expect(f.pictures).toHaveLength(1)
  expect(rawStmts(f.pictures[0].body)).toEqual([])
  expect(f.pictures[0].body.length).toBeGreaterThanOrEqual(18)
})
