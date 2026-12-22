import { describe, expect, it } from 'vitest'
import * as d from '@/model/defaults'
import type { AxisElement, Element, Plot, Style } from '@/model/types'
import { exportTikz } from '@/tikz/export'
import { importTikz } from './toModel'

const P = { x: 0, y: 0 }
const Q = { x: 3, y: 1 }
const st = (o: Partial<Style>): Style => ({ ...d.DEFAULT_STYLE, ...o })
/** Convierte sin admitir nada pendiente ni ajustes perdidos. */
const clean = (code: string): Element[] => {
  const r = importTikz(code)
  expect({ raws: r.raws.map((x) => x.reason), notes: r.notes }).toEqual({ raws: [], notes: [] })
  return r.elements
}
const one = (code: string): Element => {
  const els = clean(code)
  expect(els.map((e) => e.type)).toHaveLength(1)
  return els[0]
}

function everything(): Element[] {
  const a = {
    ...d.makeRect(P, 4, 1),
    text: 'a; b, $\\{x\\}$ 5%',
    rotate: 20,
    style: st({ fill: '#123456', textColor: '#ff0000' })
  }
  const b = { ...d.makeEllipse(Q, 2, 1), text: 'dos\nlíneas', name: 'eli' }
  const ax = d.makeAxis({ x: 1, y: -6 }, 6, 4)
  Object.assign(ax, {
    title: 'Título, [m]',
    xTicks: '0, pi/2, pi',
    yTicks: 'no',
    grid: true,
    lines: 'left',
    legendPos: 'south west'
  })
  ax.style = st({ stroke: '#ff0000', fill: '#ffffcc', lineWidth: 0.8 })
  ax.plots = [
    { ...d.makePlot('y', 0), exprY: 'sin(x)/x', legend: '$\\frac{a}{b}$' },
    { ...d.makePlot('data', 1), line: false },
    { ...d.makePlot('param', 2), legend: 'curva, dos', style: st({ stroke: '#008080', dash: 'dashed' }) },
    { ...d.makePlot('y', 3), exprY: 'atan(x)^2 + mod(x, 2)', min: '-1', max: 'pi' }
  ]
  return [
    a,
    b,
    { ...d.makeRect(Q, 1, 1), radius: 0.2, style: st({ dash: 'dotted', lineWidth: 1.2, opacity: 0.5 }) },
    { ...d.makeRect(Q, 2, 1), rotate: 30 },
    { ...d.makeEllipse(P, 1, 1), style: st({ stroke: null, fill: '#0000ff' }) },
    { ...d.makeEllipse(P, 2, 1), rotate: -40 },
    { ...d.makeText(P, 'Hola 5% & #'), fontSize: 'Large', anchor: 'north west', rotate: 45 },
    { ...d.makeLine([P, Q, { x: 1, y: 5 }], true), text: 'n', style: st({ stroke: '#ff0000' }) },
    { ...d.makeLine([P, Q, { x: 1, y: 5 }]), style: st({ arrowEnd: 'latex', arrowStart: 'circle' }) },
    { ...d.makeCurve(P, Q), text: '$c$', style: st({ arrowStart: 'bar', arrowEnd: 'stealth', dash: 'dashed' }) },
    ...(['straight', 'hv', 'vh', 'bend left', 'bend right'] as const).map((route) => ({
      ...d.makeConnector(a.id, b.id),
      route,
      text: route
    })),
    d.makeArc(P, 1, 30, 200),
    { ...d.makeArc(P, 1), sector: true, style: st({ fill: '#ffff00' }) },
    { ...d.makeDot(P), text: '$P$' },
    d.makeGrid(P, 4, 3),
    { ...d.makeGrid(P, 4, 3), step: 0.5 },
    { ...d.makeFunc({ x: 1, y: 2 }), exprY: 'exp(-x)*sin(x)', scaleX: 0.5, text: '$f$' },
    { ...d.makeFunc(P), exprY: '1/x', min: '-2', max: '2' },
    { ...d.makeFunc(P), mode: 'param', exprX: 'cos(t)', exprY: 'sin(2*t)', style: st({ arrowEnd: 'to' }) },
    ax
  ]
}

/** Gráficos de la fase 12: barras, áreas, rellenos, escalas logarítmicas y ejes polares. */
function charts(): Element[] {
  const at = (i: number): AxisElement => ({
    ...d.makeAxis({ x: 8 * (i % 3), y: 0 - 7 * Math.floor(i / 3) }, 6, 4),
    xLabel: '',
    yLabel: ''
  })
  const y = (exprY: string, o: Partial<Plot> = {}): Plot => ({ ...d.makePlot('y', 0), exprY, ...o })
  const fill = st({ stroke: '#0000ff', fill: '#ccccff' })
  const bars = [0, 1].map((i) => ({ ...d.makeBars(i), legend: `serie ${i + 1}` }))
  const lims = { xMin: '0', xMax: '4', yMin: '0', yMax: '6' }
  const line = { ...d.makePlot('data', 2), points: bars[0].points, legend: 'línea' }
  const [f, g] = [y('x^2/4', { legend: 'f' }), { ...y('x+1'), style: st({ stroke: '#ff0000' }) }]
  const polar = { ...at(6), h: 6, polar: true, grid: true, yMax: '2' }
  return [
    { ...at(0), ...lims, xNames: 'Uno, {a, b}, 5%', plots: [...bars, line] },
    { ...at(1), ...lims, barStack: true, barWidth: 1, plots: [...bars, line] },
    {
      ...at(2),
      xMin: '0',
      xMax: '4',
      yMin: '0',
      yMax: '4',
      yNames: 'Norte, Sur, Este',
      barDir: 'x',
      plots: bars.map((p) => ({ ...p, points: p.points.map((q) => ({ x: q.y, y: q.x })) }))
    },
    {
      ...at(3),
      xMin: '1',
      xMax: '1000',
      yMin: '0.1',
      yMax: '10000',
      xLog: true,
      yLog: true,
      plots: [y('x', { style: fill }), y('5*sqrt(x)', { min: '10' })]
    },
    {
      ...at(4),
      yMin: '-1',
      yMax: '5',
      plots: [
        f,
        g,
        { ...d.makeBetween(f.id, g.id, 0), min: '-1', max: '2', legend: 'área' },
        { ...d.makeBetween(f.id, '', 1), min: '-2', max: '-1' }
      ]
    },
    {
      ...at(5),
      ...lims,
      yLog: true,
      yMin: '0.01',
      yMax: '100',
      xTicks: '1, 2, 3',
      plots: [
        { ...line, legend: '', style: { ...fill, dash: 'dashed' } },
        { ...bars[0], legend: '' }
      ]
    },
    {
      ...polar,
      xTicks: '0, pi/2, pi',
      plots: [y('1+cos(x)', { legend: 'c' }), y('x/pi', { max: '2*pi/3', style: fill }), y('2*sin(2*x)^2+x')]
    },
    {
      ...polar,
      center: { x: 8, y: -14 },
      grid: false,
      plots: [
        {
          ...d.makePlot('data', 0),
          points: [
            { x: 0, y: 1 },
            { x: 90, y: 2 }
          ]
        },
        { ...d.makePlot('param', 1), exprX: 't', exprY: 't/4', max: 'pi' }
      ]
    },
    { ...at(8), plots: [y('sin(x)', { style: fill }), { ...d.makePlot('param', 1), style: { ...fill, opacity: 0.5 } }] }
  ] as Element[]
}

describe('ida y vuelta', () => {
  it('gráficos avanzados', () => {
    const src = exportTikz({ ...d.emptyDoc(), elements: charts() })
    const back = clean(src)
    expect(exportTikz({ ...d.emptyDoc(), elements: back })).toBe(src)
    const norm = (els: Element[]): unknown =>
      els.map((e) => ({
        ...e,
        id: '',
        plots: e.type === 'axis' && e.plots.map((p) => [p.kind, p.bar, p.exprY, p.min, p.max, p.legend, p.points])
      }))
    expect(norm(back)).toEqual(norm(charts()))
  })

  it('exportar, importar y exportar da el mismo código', () => {
    const src = exportTikz({ ...d.emptyDoc(), elements: everything() })
    expect(exportTikz({ ...d.emptyDoc(), elements: clean(src) })).toBe(src)
  })

  it('cada elemento vuelve con su tipo y sus valores', () => {
    const els = clean(exportTikz({ ...d.emptyDoc(), elements: everything() }))
    const types = everything().map((e) => e.type)
    expect(els.map((e) => e.type).sort()).toEqual(types.sort())
    expect(els.find((e) => e.name === 'eli')).toMatchObject({ rx: 2, ry: 1, text: 'dos\nlíneas' })
    const ax = els.find((e) => e.type === 'axis')
    expect(ax).toMatchObject({
      w: 6,
      h: 4,
      center: { x: 1, y: -6 },
      xTicks: '0, pi/2, pi',
      yTicks: 'no',
      lines: 'left'
    })
    expect(ax?.type === 'axis' && ax.plots.map((p) => [p.kind, p.min, p.legend])).toEqual([
      ['y', '', '$\\frac{a}{b}$'],
      ['data', '', ''],
      ['param', '0', 'curva, dos'],
      ['y', '-1', '']
    ])
  })
})

describe('estilos', () => {
  it('con nombre, anidados, con argumento y automáticos', () => {
    const els = clean(String.raw`\definecolor{mio}{rgb}{1,0.5,0}
\begin{tikzpicture}[base/.style={draw=#1, thick}, caja/.style={base=mio, fill=red!50!black}, every node/.style={font=\small}, >=stealth]
\node[caja, minimum size=2cm] at (1,1) {};
\draw[<->, dash dot, line width=1mm] (0,0) -- (1,0);
\node[text=blue!20] at (0,0) {t};
\end{tikzpicture}`)
    expect(els[0].style).toMatchObject({ stroke: '#ff8000', fill: '#800000', lineWidth: 0.8 })
    expect(els[1].style).toMatchObject({
      arrowStart: 'stealth',
      arrowEnd: 'stealth',
      dash: 'dashdot',
      lineWidth: 2.845
    })
    expect(els[2]).toMatchObject({ type: 'text', fontSize: 'small', style: { textColor: '#ccccff' } })
  })

  it('el color del camino llega a sus etiquetas', () => {
    expect(one('\\draw[red] (0,0) -- node[above] {a} (1,0);').style.textColor).toBe('#ff0000')
    expect(one('\\draw[red] (0,0) -- node[above, text=black] {a} (1,0);').style.textColor).toBe('#000000')
  })
})

describe('geometría', () => {
  it('transform shape y scale en un nodo agrandan caja y letra', () => {
    const [a, b, c, d] = clean(
      String.raw`\begin{tikzpicture}[scale=1.2]
\node[draw, minimum size=1cm] at (1,0) {a};
\begin{scope}[transform shape, rotate=30]
\node[draw, minimum size=1cm] at (0,1) {b};
\end{scope}
\node[draw, minimum width=2cm, minimum height=1cm, scale=0.5] at (2,0) {c};
\node[draw, minimum width=1cm, minimum height=2cm, transform shape] at (3,0) {d};
\end{tikzpicture}`
    )
    expect(a).toMatchObject({ w: 1, h: 1, fontSize: 'normalsize' })
    expect(b).toMatchObject({ w: 1.2, h: 1.2, fontSize: 'large', rotate: 30 })
    expect(c).toMatchObject({ w: 1, h: 0.5 })
    expect(d).toMatchObject({ w: 1.2, h: 2.4 })
  })

  it('transformaciones de figura, scope y orden', () => {
    const els = clean(String.raw`\begin{tikzpicture}[scale=2]
\begin{scope}[shift={(1,1)}, rotate=90]
  \draw (0,0) -- (1,0);
  \draw (0,0) rectangle (2,1);
  \draw[xshift=1cm] (0,0) circle (0.5);
  \draw (1,0) arc (0:90:1);
\end{scope}
\draw[rotate=30] (0,0) rectangle (1,1);
\draw[x=0.5cm] (2,0) -- (4,1);
\end{tikzpicture}`)
    expect(els[0]).toMatchObject({
      points: [
        { x: 2, y: 2 },
        { x: 2, y: 4 }
      ]
    })
    expect(els[1]).toMatchObject({ center: { x: 1, y: 4 }, w: 2, h: 4 })
    expect(els[1].rotate).toBeUndefined()
    expect(els[2]).toMatchObject({ center: { x: 2, y: 4 }, rx: 1, ry: 1 })
    expect(els[3]).toMatchObject({ type: 'arc', center: { x: 2, y: 2 }, r: 2, start: 90, end: 180 })
    expect(els[4]).toMatchObject({ w: 2, h: 2, rotate: 30 })
    expect(els[5]).toMatchObject({
      points: [
        { x: 2, y: 0 },
        { x: 4, y: 2 }
      ]
    })
  })

  it('coordenadas relativas, polares, con nombre, perpendiculares y calculadas', () => {
    const els = clean(String.raw`\coordinate (A) at (1,1); \coordinate (B) at ($(A)+(2,0)$);
\draw (A) -- ++(0,1) -- +(5,5) -- ++(1,0) -- (90:3) -- (A |- B) -- ($(A)!0.5!(B)$) -- ([yshift=1cm]B);`)
    expect(els[0]).toMatchObject({
      points: [
        { x: 1, y: 1 },
        { x: 1, y: 2 },
        { x: 6, y: 7 },
        { x: 2, y: 2 },
        { x: 0, y: 3 },
        { x: 1, y: 1 },
        { x: 2, y: 1 },
        { x: 3, y: 2 }
      ]
    })
  })

  it('caminos mixtos: piezas agrupadas, con la punta solo al final', () => {
    const els = clean('\\draw[->] (0,0) -- (1,0) .. controls (2,0) and (2,1) .. (2,2) arc (0:90:1) -- (0,3) -- (0,4);')
    expect(els.map((e) => e.type)).toEqual(['line', 'curve', 'arc', 'line'])
    expect(els.map((e) => e.style.arrowEnd)).toEqual(['none', 'none', 'none', 'to'])
    expect(new Set(els.map((e) => e.group)).size).toBe(1)
    expect(els[0].group).toBeTruthy()
  })
})

describe('nodos y conectores', () => {
  it('posiciones relativas, encadenados y anclas', () => {
    const els =
      clean(String.raw`\begin{tikzpicture}[node distance=2cm, every node/.style={draw, minimum size=1cm, inner sep=0}]
\node (a) at (0,0) {A};
\node[right=of a] (b) {B};
\node[circle, below of=a] (c) {C};
\draw[->] (a) -- (b) node[midway, above, draw=none, minimum size=0] {};
\draw[->] (a) -- (c) -- (b);
\draw (a.east) -- (b.north west);
\end{tikzpicture}`)
    expect(els[1]).toMatchObject({ type: 'rect', center: { x: 3, y: 0 }, name: 'b' })
    expect(els[2]).toMatchObject({ type: 'ellipse', center: { x: 0, y: -2 }, rx: 0.5 })
    const links = els.filter((e) => e.type === 'connector')
    expect(links.map((e) => [e.from, e.to])).toEqual([
      [els[0].id, els[1].id],
      [els[0].id, els[2].id],
      [els[2].id, els[1].id]
    ])
    expect(links.map((e) => e.style.arrowEnd)).toEqual(['to', 'none', 'to'])
    expect(els[els.length - 1]).toMatchObject({
      points: [
        { x: 0.5, y: 0 },
        { x: 2.5, y: 0.5 }
      ]
    })
  })

  it('etiquetas con auto y edges', () => {
    const els = clean(String.raw`\node[draw] (a) at (0,0) {A}; \node[draw] (b) at (3,0) {B};
\path[->, auto] (a) edge node {x} (b) edge[bend left] node[swap] {y} (b);`)
    const [x, y] = els.filter((e) => e.type === 'connector')
    expect(x).toMatchObject({ text: 'x', route: 'straight', style: { arrowEnd: 'to' } })
    expect(y).toMatchObject({ text: '', route: 'bend left' })
    expect(els[els.length - 1]).toMatchObject({ type: 'text', text: 'y', anchor: 'north' })
  })

  it('un nodo con varias etiquetas', () => {
    const els = clean('\\node[draw, label=above:{arriba}, label={[red]right:$d$}] at (0,0) {A};')
    expect(els.map((e) => 'text' in e && [e.text, e.style.textColor])).toEqual([
      ['A', '#000000'],
      ['arriba', '#000000'],
      ['$d$', '#ff0000']
    ])
  })

  it('nombres no válidos o ya usados cambian, también en los bloques sin convertir', () => {
    const r = importTikz(
      '\\node[draw] (q 1) at (0,0) {A}; \\node[draw] (b) at (1,0) {B}; \\draw (q 1) parabola (b.north);',
      { taken: ['b'] }
    )
    expect(r.elements.map((e) => e.name)).toEqual(['q_1', 'b_2', undefined])
    expect(r.elements[2]).toMatchObject({ type: 'raw', code: '\\draw (q_1) parabola (b_2.north);' })
  })
})

describe('lo que no se convierte', () => {
  it('queda como bloque completo, con su contexto', () => {
    const r = importTikz(String.raw`% \usetikzlibrary{calc, decorations.pathmorphing}
\definecolor{mio}{HTML}{FF0000}
\begin{tikzpicture}[scale=2, usado/.style={thick}, otro/.style={red}]
\coordinate (A) at (1,1);
\begin{scope}[xshift=1cm]
  \draw[mio, usado, decorate] (0,0) -- (A);
\end{scope}
\draw (0,0) -- (1,0);
\end{tikzpicture}`)
    expect(r.raws).toMatchObject([{ line: 6, reason: 'La opción «decorate» no se admite.' }])
    expect(r.elements.map((e) => e.type)).toEqual(['raw', 'line'])
    expect(r.elements[0]).toMatchObject({
      libs: ['calc', 'decorations.pathmorphing'],
      code: String.raw`\definecolor{mio}{HTML}{FF0000}
\coordinate (A) at (2,2);
\begin{scope}[scale=2, usado/.style=thick, xshift=1cm]
  \draw[mio, usado, decorate] (0,0) -- (A);
\end{scope}`
    })
    const code = exportTikz({ ...d.emptyDoc(), elements: r.elements })
    expect(code).toContain('% \\usetikzlibrary{calc,decorations.pathmorphing}')
    expect(code).toContain('  \\begin{scope}[scale=2')
  })

  it('un edge que falla no estropea los demás', () => {
    const r = importTikz(
      '\\node[draw] (a) at (0,0) {A}; \\node[draw] (b) at (3,0) {B}; \\path[->] (a) edge (b) edge[loop above] node {x} (a);'
    )
    expect(r.elements.map((e) => e.type)).toEqual(
      ['rect', 'rect', 'raw', 'connector'].sort((a, b) => (a === 'raw' ? 1 : b === 'raw' ? -1 : 0))
    )
    expect(r.elements.find((e) => e.type === 'raw')).toMatchObject({
      code: '\\path[->] (a) edge[loop above] node {x} (a);'
    })
  })

  it('ajustes ignorados: se avisa', () => {
    expect(importTikz('\\draw[shorten >=2pt, densely dashed] (0,0) -- (1,1);').notes).toEqual([
      'shorten >=2pt',
      'densely dashed'
    ])
  })
})

it('las funciones en grados se exportan sin conversiones de más', () => {
  const els = clean('\\draw[domain=0:2] plot (\\x, {0.3*sin(360*\\x)-0.6});')
  expect(exportTikz({ ...d.emptyDoc(), elements: els })).toContain('{0.3*sin(360*\\x)-0.6}')
})

it('los colores de un bloque llevan los que necesitan y no pisan los del exportador', () => {
  const r = importTikz('\\colorlet{a}{red!50}\\colorlet{c1}{a!50}\\draw[c1, decorate] (0,0) -- (1,0);')
  expect(r.elements[0]).toMatchObject({
    code: '\\begin{scope}\n\\colorlet{a}{red!50}\n\\colorlet{c1}{a!50}\n\\draw[c1, decorate] (0,0) -- (1,0);\n\\end{scope}'
  })
})

describe('ejes de pgfplots', () => {
  it('ejes corrientes: tamaño, límites automáticos, ciclo de colores y leyenda', () => {
    const el =
      one(String.raw`\begin{tikzpicture}\begin{axis}[width=8cm, height=6cm, xlabel={Tiempo (s)}, xmin=0, ymajorgrids=true, axis lines=middle, legend pos=north west]
\addplot coordinates {(0,1) (10,3)};
\addplot[red, thick, domain=0:10, samples=30] {2*sin(deg(x))};
\addplot table[x=a, y=c] {
a b c
1 9 2
2 9 -1
};
\legend{uno, $\sin$}
\end{axis}\end{tikzpicture}`)
    if (el.type !== 'axis') throw new Error()
    expect(el).toMatchObject({
      xMin: '0',
      xMax: '11',
      xLabel: 'Tiempo (s)',
      grid: true,
      lines: 'middle',
      legendPos: 'north west'
    })
    expect(el.w).toBeCloseTo(8 - 45 / 28.4528, 4)
    expect(el.center.x).toBeCloseTo(el.w / 2, 4)
    expect(el.plots.map((p) => [p.kind, p.mark, p.style.stroke, p.legend])).toEqual([
      ['data', '*', '#0000ff', 'uno'],
      ['y', 'none', '#ff0000', '$\\sin$'],
      ['data', '*', '#734d26', '']
    ])
    expect(el.plots[1]).toMatchObject({ exprY: '2*sin(x)', min: '', max: '10', samples: 30 })
    expect(el.plots[2].points).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: -1 }
    ])
  })

  it('barras con nombres simbólicos', () => {
    const el =
      one(String.raw`\begin{axis}[ybar, symbolic x coords={Lunes, Martes, Jueves}, xtick=data, ymin=0, enlarge x limits=0.25, bar width=0.2cm]
\addplot coordinates {(Lunes,3) (Jueves,5)};
\addplot[fill=green] coordinates {(Martes,2)};
\legend{a, b}
\end{axis}`)
    if (el.type !== 'axis') throw new Error()
    expect(el).toMatchObject({
      xNames: 'Lunes, Martes, Jueves',
      xTicks: '',
      xMin: '0.5',
      xMax: '3.5',
      yMin: '0',
      yMax: '5.5'
    })
    expect(el.barWidth).toBeCloseTo(0.2)
    expect(el.plots.map((p) => [p.bar, p.style.fill, p.points.length])).toEqual([
      [true, '#b3b3ff', 2],
      [true, '#00ff00', 1]
    ])
    expect(el.plots[0].points[1]).toEqual({ x: 3, y: 5 })
  })

  it('escalas logarítmicas y polares de otros entornos', () => {
    const log = one('\\begin{semilogyaxis}[xmin=0,xmax=1]\\addplot[domain=0:1] {10^x};\\end{semilogyaxis}')
    expect(log).toMatchObject({ yLog: true, xLog: false, yMin: '0.7943', yMax: '12.59' })
    const polar = one('\\begin{polaraxis}\\addplot[domain=0:180, samples=50] {rad(x)+sin(3*x)};\\end{polaraxis}')
    expect(polar.type === 'axis' && polar.plots[0]).toMatchObject({ exprY: 'x+sin(3*x)', min: '', max: 'pi' })
  })

  it('grados de pgfplots y lo que obliga a dejar los ejes como código', () => {
    const el = one('\\begin{axis}[xmin=0,xmax=360,ymin=-1,ymax=1]\\addplot[domain=0:360] {sin(x)};\\end{axis}')
    expect(el.type === 'axis' && el.plots[0].exprY).toBe('sin(x*pi/180)')
    const r = importTikz('\\begin{axis}[view={0}{90}]\\addplot coordinates {(0,1)};\\end{axis}')
    expect(r.elements).toMatchObject([{ type: 'raw', reason: 'La opción «view» de unos ejes no se admite.' }])
  })
})

it('nunca lanza con código cortado', () => {
  const code = exportTikz({ ...d.emptyDoc(), elements: everything() })
  for (let i = 0; i < code.length; i += 41) expect(() => importTikz(code.slice(0, i))).not.toThrow()
})
