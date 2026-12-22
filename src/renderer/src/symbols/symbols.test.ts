import { describe, expect, it } from 'vitest'
import { emptyDoc, makeConnector, makeRect, makeSymbol } from '@/model/defaults'
import { connectorGeomOf, elementBox } from '@/model/geom'
import type { ConnectorElement, Doc, Element, SymbolElement } from '@/model/types'
import { importTikz } from '@/importer/toModel'
import { parseDoc, serializeDoc } from '@/io/file'
import { exportTikz } from '@/tikz/export'
import { findSymbols, SYMBOL_GROUPS, SYMBOLS } from './library'
import { pieces } from './shape'
import { nearestPin, pinPoint } from './symbol'

const doc = (elements: Element[]): Doc => ({ ...emptyDoc(), elements })
const all = [...SYMBOLS.values()]
const sym = (id: string, x: number, y: number, o: Partial<SymbolElement> = {}): SymbolElement => ({
  ...makeSymbol({ x, y }, id),
  ...o
})
const back = (d: Doc): Element[] => {
  const r = importTikz(exportTikz(d))
  expect({ raws: r.raws, notes: r.notes }).toEqual({ raws: [], notes: [] })
  return r.elements
}

describe('biblioteca', () => {
  it('ids únicos y válidos como nombre de TikZ', () => {
    expect(SYMBOLS.size).toBe(SYMBOL_GROUPS.reduce((n, g) => n + g.items.length, 0))
    for (const s of all) expect(s.id).toMatch(/^[a-z][a-z0-9_]*$/)
  })

  it.each(all.map((s) => [s.id, s] as const))('%s: los trazos y terminales caben en su caja', (_, s) => {
    const src = [s.body, s.draw, s.solid].filter((x) => x !== undefined)
    expect(src.length).toBeGreaterThan(0)
    for (const p of src.flatMap(pieces).flatMap((x) => (x.c === 'C' ? [x.p[2]] : x.p))) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(s.w / 2 + 0.01)
      expect(Math.abs(p.y)).toBeLessThanOrEqual(s.h / 2 + 0.01)
    }
    expect(Object.keys(s.pins).length).toBeGreaterThan(0)
    for (const [x, y] of Object.values(s.pins)) {
      expect(Math.abs(x)).toBeLessThanOrEqual(s.w / 2)
      expect(Math.abs(y)).toBeLessThanOrEqual(s.h / 2)
    }
  })

  it('busca sin tildes, por etiquetas y por grupo', () => {
    const ids = (q: string): string[] => findSymbols(q).flatMap((g) => g.items.map((s) => s.id))
    expect(ids('bateria')).toEqual(['pila', 'bateria'])
    expect(ids('puerta nand')).toEqual(['nand'])
    expect(ids('mecanica muelle')).toEqual(['muelle'])
    expect(ids('zzz')).toEqual([])
  })
})

describe('exportar e importar', () => {
  it('una definición por símbolo y una línea por uso', () => {
    const code = exportTikz(doc([sym('fusible', 0, 0), sym('fusible', 3, 0, { text: '$F_1$', rotate: 90 })]))
    expect(code).toBe(`% \\usepackage{tikz}
\\begin{tikzpicture}[
  fusible/.pic={\\draw[pic actions] (-.4,-.14) rectangle (.4,.14); \\draw (-1,0) -- (1,0);}
]
  \\pic at (0,0) {fusible};
  \\pic[rotate=90] at (3,0) {fusible} node[left] at (2.75,0) {$F_1$};
\\end{tikzpicture}
`)
  })

  it('los cables van de terminal a terminal', () => {
    const [a, b] = [sym('nand', 0, 0), sym('nor', 4, 1)]
    const c: ConnectorElement = { ...makeConnector(a.id, b.id), fromPin: 'out', toPin: 'b', route: 'hv' }
    const d = doc([a, b, c])
    const g = connectorGeomOf(c, d.elements)!
    expect([g.pts[0], g.pts[g.pts.length - 1]]).toEqual([
      { x: 1, y: 0 },
      { x: 3, y: 0.75 }
    ])
    const code = exportTikz(d)
    expect(code).toContain('\\draw[->] (n1-out) -| (n2-b);')
    expect(code).toContain('(1,0) coordinate (-out)')
    expect(exportTikz(doc(back(d)))).toBe(code)
  })

  it('todos vuelven iguales, con giro, reflejo, tamaño, estilo y etiqueta', () => {
    const els = all.map((s, i) => {
      const el = sym(s.id, 4 * (i % 8), -4 * Math.floor(i / 8), {
        text: '$x$',
        side: (['n', 's', 'e', 'w', 'c'] as const)[i % 5],
        flip: i % 2 === 1
      })
      if (i % 4 !== 0) el.rotate = [0, 90, 180, 37][i % 4]
      if (i % 3 === 0) el.w *= 1.5
      if (i % 5 === 0) el.h *= 2
      if (i % 7 === 0) Object.assign(el.style, { stroke: '#ff0000', fill: '#ffff00', lineWidth: 0.8 })
      return el
    })
    const d = doc(els)
    const again = back(d) as SymbolElement[]
    expect(exportTikz(doc(again))).toBe(exportTikz(d))
    expect(again.map((e) => [e.symbol, e.side, e.flip, e.rotate ?? 0, e.text])).toEqual(
      els.map((e) => [e.symbol, e.side, e.flip, e.rotate ?? 0, e.text])
    )
    again.forEach((e, i) => {
      expect(e.w).toBeCloseTo(els[i].w, 2)
      expect(e.h).toBeCloseTo(els[i].h, 2)
    })
  })

  it('dentro de un scope girado y escalado', () => {
    const src = exportTikz(doc([sym('pila', 1, 0)]))
      .replace('\\pic', '\\begin{scope}[scale=2, rotate=90]\\pic')
      .replace('{pila};', '{pila};\\end{scope}')
    const [el] = importTikz(src).elements
    expect(el).toMatchObject({ type: 'symbol', center: { x: 0, y: 2 }, w: 4, h: 2, rotate: 90 })
  })

  it('un \\pic ajeno queda como código con su definición', () => {
    const src = '\\begin{tikzpicture}[pila/.pic={\\draw (0,0) circle (1);}]\n\\pic at (1,1) {pila};\n\\end{tikzpicture}'
    const r = importTikz(src)
    expect(r.raws).toHaveLength(1)
    expect(exportTikz(doc(r.elements))).toContain('pila/.pic={\\draw (0,0) circle (1);}')
  })

  it('se guarda y se abre; uno desconocido se descarta', () => {
    const a = sym('motor', 0, 0, { flip: true, side: 'c' })
    const b = makeRect({ x: 5, y: 0 }, 1, 1)
    const c: ConnectorElement = { ...makeConnector(a.id, b.id), fromPin: 'b' }
    const text = serializeDoc(doc([a, b, c]))
    const r = parseDoc(text)
    expect(r.ok && r.doc.elements).toEqual([a, b, c])
    const bad = parseDoc(text.replace('"motor"', '"nada"'))
    expect(bad.ok && bad.skipped).toBe(2)
  })
})

it('terminales y caja siguen al símbolo girado y reflejado', () => {
  const el = sym('npn', 2, 3, { flip: true, rotate: 90 })
  expect(pinPoint(el, 'b').x).toBeCloseTo(2)
  expect(pinPoint(el, 'b').y).toBeCloseTo(3.5)
  expect(nearestPin(el, { x: 1, y: 2 }).pin).toBe('c')
  const box = elementBox(el)
  expect([box.maxX - box.minX, box.maxY - box.minY]).toEqual([1.5, 1].map((v) => expect.closeTo(v, 6)))
})
