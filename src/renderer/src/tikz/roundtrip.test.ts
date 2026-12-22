// Figuras escritas a mano → la aplicación → código → la aplicación otra vez. Nada debe cambiar por el camino.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as d from '@/model/defaults'
import { elementBox } from '@/model/geom'
import { scaled } from '@/model/scale'
import type { Doc, DocSettings, Element } from '@/model/types'
import { importTikz } from '@/importer/toModel'
import { parseDoc, serializeDoc } from '@/io/file'
import { exportTikz } from './export'

const DIR = join(__dirname, 'fixtures')
const FIGURES = readdirSync(DIR).map((f): [string, string] => [f, readFileSync(join(DIR, f), 'utf8')])
const doc = (elements: Element[], settings: Partial<DocSettings> = {}): Doc => ({
  ...d.emptyDoc(),
  elements,
  settings: { ...d.DEFAULT_SETTINGS, ...settings }
})
/** Órdenes que quedan como código en cada figura. */
const RAWS: Record<string, number> = {
  'automata.tikz': 1, // lazo
  'circuito.tikz': 1, // puntas |<->|
  'ctz_log.tikz': 1, // termistor
  'geom.tikz': 2, // relleno con curvas, y esquinas redondeadas en líneas
  'varios.tikz': 1 // llave
}

/** Tipo y caja de cada figura. */
const boxes = (els: Element[]): [string, number[]][] =>
  els.map((e) => [e.type, Object.values(elementBox(e, els)).map((v) => (Number.isFinite(v) ? v : 0))])

describe.each(FIGURES)('%s', (file, src) => {
  const first = importTikz(src)

  it('se importa', () => {
    expect(first.elements.length).toBeGreaterThan(0)
    expect(first.raws.map((r) => r.reason)).toHaveLength(RAWS[file] ?? 0)
  })

  it('exportar → importar → exportar da el mismo código', () => {
    const code = exportTikz(doc(first.elements))
    expect(exportTikz(doc(importTikz(code).elements))).toBe(code)
  })

  it('las figuras vuelven a su sitio', () => {
    const settings = { decimals: 5 }
    const back = importTikz(exportTikz(doc(first.elements, settings))).elements
    const sort = (els: Element[]): [string, number[]][] =>
      boxes(els.filter((e) => e.type !== 'raw')).sort((a, b) => a[0].localeCompare(b[0]))
    const [a, b] = [sort(first.elements), sort(back)]
    expect(b.map((x) => x[0])).toEqual(a.map((x) => x[0]))
    b.forEach(([type, box], i) => box.forEach((v, k) => expect(Math.abs(v - a[i][1][k]), type).toBeLessThan(0.01)))
  })

  it('guardar y abrir no cambia el código', () => {
    const src = doc(first.elements, { scale: 0.5, header: false })
    const r = parseDoc(serializeDoc(src))
    if (!r.ok) throw new Error(r.error)
    expect(r.skipped).toBe(0)
    expect(exportTikz(r.doc)).toBe(exportTikz(src))
  })
})

describe('escala y cabecera', () => {
  const P = { x: 2, y: 4 }
  it('multiplica las medidas y deja letras y grosores', () => {
    const els = [
      { ...d.makeRect(P, 4, 2), text: 'a', radius: 0.4 },
      d.makeGrid(P, 4, 2),
      { ...d.makeDot(P), text: 'P' },
      d.makeFunc(P),
      { ...d.makeRaw(P, '\\pic {x};', '', ''), shift: { x: 1, y: 0 } }
    ]
    expect(exportTikz(doc(els, { scale: 0.5, header: false }))).toBe(`\\begin{tikzpicture}
  \\node[draw, rounded corners=0.2cm, minimum width=2cm, minimum height=1cm] at (1,2) {a};
  \\draw[lightgray, very thin, step=0.5] (0,1.5) grid (2,2.5);
  \\fill (1,2) circle (1.5pt) node[above right] {P};
${exportTikz(doc([scaled(els[3], 0.5)])).split('\n')[2]}
  \\begin{scope}[shift={(0.5,0)}, scale=0.5]
    \\pic {x};
  \\end{scope}
\\end{tikzpicture}
`)
  })

  it('no toca el dibujo y vale para todos los tipos', () => {
    const axis = { ...d.makeAxis(P, 6, 4), barWidth: 1 }
    const all: Element[] = [axis, d.makeAxis3D(P, 6, 4), d.makeImage(P, 4, 2, 'a', ''), d.makeArc(P, 1)]
    all.push(d.makeCurve(P, { x: 0, y: 0 }), d.makeLine([P, { x: 0, y: 0 }]), d.makeEllipse(P, 2, 1), d.makeFunc(P))
    const copy = structuredClone(all)
    for (const el of all) {
      const [a, b] = [elementBox(el), elementBox(scaled(el, 2))]
      for (const k of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(b[k], el.type).toBeCloseTo(2 * a[k], 4)
    }
    expect(all).toEqual(copy)
  })

  it('sin cabecera quedan los colores propios', () => {
    const el = { ...d.makeRect(P, 1, 1), style: { ...d.DEFAULT_STYLE, stroke: '#123456' } }
    expect(exportTikz(doc([el], { header: false })).split('\n')[0]).toBe('\\definecolor{c1}{HTML}{123456}')
  })
})
