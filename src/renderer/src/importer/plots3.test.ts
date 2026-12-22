import { describe, expect, it } from 'vitest'
import * as d from '@/model/defaults'
import type { Axis3DElement, Element, Plot3, Style } from '@/model/types'
import { exportTikz } from '@/tikz/export'
import { parseDoc, serializeDoc } from '@/io/file'
import { importTikz } from './toModel'

const st = (o: Partial<Style>): Style => ({ ...d.DEFAULT_STYLE, ...o })
const code = (elements: Element[]): string => exportTikz({ ...d.emptyDoc(), elements })
const clean = (src: string): Element[] => {
  const r = importTikz(src)
  expect({ raws: r.raws.map((x) => x.reason), notes: r.notes }).toEqual({ raws: [], notes: [] })
  return r.elements
}
const body = (opts: string, plots: string): string => `\\begin{axis}[${opts}]\n${plots}\n\\end{axis}`
const one = (src: string): Axis3DElement => {
  const [el] = clean(src)
  if (el.type !== 'axis3d') throw new Error(el.type)
  return el
}

/** Un ejemplo de todo lo que admiten los ejes 3D. */
function axes(): Axis3DElement[] {
  const at = (i: number): Axis3DElement => ({
    ...d.makeAxis3D({ x: 10 * (i % 3), y: 0 - 9 * Math.floor(i / 3) }, 6, 5)
  })
  const surf = (exprZ: string, o: Partial<Plot3> = {}): Plot3 => ({ ...d.makePlot3('surf', 0), exprZ, ...o })
  const curve = { ...d.makePlot3('curve', 1), legend: 'hélice' }
  const data = {
    ...d.makePlot3('data', 2),
    legend: 'datos',
    line: true,
    style: st({ stroke: '#008000', dash: 'dashed' })
  }
  return [
    at(0),
    {
      ...at(1),
      az: 60,
      el: 45,
      grid: true,
      colorbar: true,
      title: 'Silla',
      plots: [surf('x^2-y^2', { shader: 'interp' })],
      zMin: '-9',
      zMax: '9',
      colormap: 'jet'
    },
    { ...at(2), az: -30, el: 20, zMin: '0', zMax: '2', plots: [curve, data], colormap: 'hot' },
    {
      ...at(3),
      lines: 'middle',
      zMin: '-1',
      zMax: '4',
      colormap: 'hot',
      plots: [
        surf('x/2+1', { style: st({ stroke: '#0000ff', fill: '#ccccff' }), samples: 9, legend: 'plano' }),
        surf('0', { style: st({ stroke: null, fill: '#ff0000', opacity: 0.5 }), samples: 9 })
      ]
    },
    {
      ...at(4),
      lines: 'none',
      colormap: 'hot',
      plots: [surf('cos(x*y)', { look: 'mesh', style: st({ stroke: '#000000' }), min: '-2', max: '2', yMin: '0' })]
    },
    {
      ...at(5),
      az: 0,
      el: 90,
      zMin: '0',
      zMax: '3',
      plots: [surf('sqrt(9-x^2-y^2)', { shader: 'flat', legend: '$z$' })],
      legendPos: 'outer north east',
      colormap: 'cool'
    },
    {
      ...at(6),
      az: 200,
      el: -20,
      zMin: '-3',
      zMax: '3',
      xTicks: '-2, 0, 2',
      zTicks: 'no',
      style: st({ stroke: '#ff0000', fill: '#ffffcc' }),
      plots: [surf('1/(x*y)', { samples: 10, look: 'mesh' })]
    },
    {
      ...at(7),
      az: 130,
      zMin: '0',
      zMax: '0.003',
      xMin: '-2000',
      xMax: '2000',
      fontSize: 'small',
      plots: [{ ...curve, exprX: '1000*cos(t)', exprZ: 't/5000', legend: '' }]
    },
    { ...at(8), az: 90, el: 0, plots: [surf('sin(x)*cos(y)', { samples: 15 })], colormap: 'greenyellow' }
  ]
}

describe('ejes 3D', () => {
  it('exportar, importar y exportar da el mismo código', () => {
    const src = code(axes())
    const back = clean(src)
    expect(back.every((e) => e.type === 'axis3d')).toBe(true)
    expect(code(back)).toBe(src)
    const norm = (e: Axis3DElement): unknown => ({
      ...e,
      id: '',
      plots: e.plots.map((p) => ({
        ...p,
        id: '',
        exprX: '',
        exprY: '',
        points: p.kind === 'data' && p.points,
        smooth: false,
        line: true,
        min: p.kind !== 'data' && p.min,
        max: p.kind !== 'data' && p.max,
        exprZ: p.kind !== 'data' && p.exprZ,
        samples: p.kind !== 'data' && p.samples
      }))
    })
    expect(norm(back[1] as Axis3DElement)).toEqual(norm(axes()[1]))
    expect(norm(back[2] as Axis3DElement)).toEqual(norm(axes()[2]))
  })

  it('código corto con lo de siempre', () => {
    const el = { ...d.makeAxis3D({ x: 3.5, y: 3 }, 7, 6), colormap: 'hot' as const }
    expect(code([el])).toContain(`  \\begin{axis}[
    scale only axis, width=7cm, height=6cm,
    xmin=-3, xmax=3, ymin=-3, ymax=3, zmin=-1, zmax=1,
    xlabel=$x$, ylabel=$y$, zlabel=$z$
  ]
    \\addplot3[surf, domain=-3:3] {sin(deg(x))*cos(deg(y))};
  \\end{axis}`)
  })

  it('guardar y abrir', () => {
    const doc = { ...d.emptyDoc(), elements: axes() }
    const r = parseDoc(serializeDoc(doc))
    if (!r.ok) throw new Error(r.error)
    expect(code(r.doc.elements)).toBe(code(axes()))
    expect(r.doc.elements[2]).toMatchObject({
      type: 'axis3d',
      plots: [{ kind: 'curve' }, { points: axes()[2].plots[1].points }]
    })
  })

  it('código escrito a mano', () => {
    const el = one(
      body(
        'view={60}{30}, xlabel=$a$, colormap/jet, colorbar, legend pos=north west',
        `\\addplot3[surf, domain=0:360, y domain=0:2, samples=20] {sin(x)*y};
\\addplot3[only marks, red] coordinates {(0,0,3) (90,1,-1)};
\\legend{uno, dos}`
      )
    )
    expect(el).toMatchObject({
      az: 60,
      el: 30,
      xLabel: '$a$',
      colormap: 'jet',
      colorbar: true,
      xMin: '0',
      xMax: '360',
      yMin: '0',
      yMax: '2',
      zMax: '3'
    })
    expect(constant(el.zMin)).toBeCloseTo(-2, 1)
    expect(el.plots[0]).toMatchObject({
      kind: 'surf',
      exprZ: 'sin(x*pi/180)*y',
      min: '',
      yMax: '',
      samples: 20,
      legend: 'uno'
    })
    expect(el.plots[1]).toMatchObject({
      kind: 'data',
      line: false,
      mark: '*',
      legend: 'dos',
      style: { stroke: '#ff0000' }
    })
    const p = one(body('', '\\addplot3[domain=0:1, samples y=0, blue, variable=\\u] (u, {u^2}, {2*u});')).plots[0]
    expect(p).toMatchObject({ kind: 'curve', exprX: 't', exprY: 't^2', exprZ: '2*t' })
    expect(one(body('', '\\addplot3[mesh] (x, y, {x+y});')).plots[0]).toMatchObject({
      look: 'mesh',
      exprZ: 'x+y',
      style: { stroke: null }
    })
  })

  it('lo que no se admite queda como código', () => {
    const why = (opts: string, plot: string): string => {
      const r = importTikz(body(opts, plot))
      expect(r.elements.map((e) => e.type)).toEqual(['raw'])
      return r.raws[0].reason
    }
    expect(why('', '\\addplot3[surf] ({cos(x)}, {sin(x)}, y);')).toContain('paramétricas')
    expect(why('', '\\addplot3[surf] coordinates {(0,0,1) (1,0,1)};')).toContain('dadas por puntos')
    expect(why('', '\\addplot3[contour gnuplot] {x};')).toContain('contour')
    expect(why('colormap={a}{rgb=(0,0,0)}', '\\addplot3[surf] {x};')).toContain('mapa de colores')
  })
})

function constant(s: string): number {
  return Number(s)
}
