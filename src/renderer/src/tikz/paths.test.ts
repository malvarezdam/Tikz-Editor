import { describe, expect, it } from 'vitest'
import type { Doc, Element } from '@/model/types'
import { emptyDoc, makeConnector, makeCurve, makeEllipse, makeLine, makeRect, makeText } from '@/model/defaults'
import { ColorNamer } from './color'
import { renderCode } from './nodes'
import { arrowOption, pathCode } from './paths'
import { exportTikz, nodeNames } from './export'

const pts = [
  { x: 0, y: 0 },
  { x: 2, y: 0 },
  { x: 2, y: 1.5 }
]
const line = (el: Parameters<typeof pathCode>[0], names = new Map<string, string>()): string | null => {
  const c = pathCode(el, names, new ColorNamer(), 2)
  return c ? renderCode(c) : null
}
const docOf = (elements: Element[]): Doc => ({ ...emptyDoc(), elements })

describe('paths', () => {
  it('arrowOption: forma corta o arrows.meta', () => {
    expect(arrowOption('none', 'none')).toEqual({ opt: null, lib: null })
    expect(arrowOption('none', 'to')).toEqual({ opt: '->', lib: null })
    expect(arrowOption('to', 'to')).toEqual({ opt: '<->', lib: null })
    expect(arrowOption('none', 'stealth')).toEqual({ opt: '-{Stealth}', lib: 'arrows.meta' })
    expect(arrowOption('bar', 'latex')).toEqual({ opt: '{Bar}-{Latex}', lib: 'arrows.meta' })
  })

  it('líneas abiertas, cerradas y con etiqueta', () => {
    const l = makeLine(pts)
    expect(line(l)).toBe('\\draw (0,0) -- (2,0) -- (2,1.5);')
    l.style.arrowEnd = 'stealth'
    l.text = '$a$'
    expect(line(l)).toBe('\\draw[-{Stealth}] (0,0) -- node[above] {$a$} (2,0) -- (2,1.5);')
    const t = makeLine(pts, true)
    t.style.fill = '#ccccff'
    t.style.arrowEnd = 'to'
    expect(line(t)).toBe('\\draw[fill=blue!20] (0,0) -- (2,0) -- (2,1.5) -- cycle;')
    t.style.stroke = null
    expect(line(t)).toBe('\\fill[blue!20] (0,0) -- (2,0) -- (2,1.5) -- cycle;')
    t.style.fill = null
    expect(line(t)).toBeNull()
  })

  it('curvas y conectores', () => {
    const c = makeCurve({ x: 0, y: 0 }, { x: 3, y: 0 })
    c.text = 'x'
    c.fontSize = 'small'
    expect(line(c)).toBe('\\draw (0,0) .. controls (1,0.75) and (2,0.75) .. node[above, font=\\small] {x} (3,0);')
    const k = makeConnector('a', 'b')
    const names = new Map([
      ['a', 'n1'],
      ['b', 'n2']
    ])
    expect(line(k, names)).toBe('\\draw[->] (n1) -- (n2);')
    k.route = 'hv'
    expect(line(k, names)).toBe('\\draw[->] (n1) -| (n2);')
    k.route = 'bend left'
    k.text = 'sí'
    expect(line(k, names)).toBe('\\draw[->] (n1) to[bend left] node[above] {sí} (n2);')
    expect(line(k)).toBeNull()
  })

  it('export: nombres automáticos y conectores al final', () => {
    const a = makeRect({ x: 0, y: 0 }, 2, 1)
    const b = makeEllipse({ x: 4, y: 0 }, 1, 0.5)
    b.name = 'n1'
    const k = makeConnector(a.id, b.id)
    const doc = docOf([k, a, b])
    expect([...nodeNames(doc).values()]).toEqual(['n2', 'n1'])
    expect(exportTikz(doc)).toBe(
      [
        '% \\usepackage{tikz}',
        '% \\usetikzlibrary{shapes.geometric}',
        '\\begin{tikzpicture}',
        '  \\node[draw, minimum width=2cm, minimum height=1cm] (n2) at (0,0) {};',
        '  \\node[draw, ellipse, minimum width=2cm, minimum height=1cm] (n1) at (4,0) {};',
        '  \\draw[->] (n2) -- (n1);',
        '\\end{tikzpicture}',
        ''
      ].join('\n')
    )
  })

  it('export: conector con un extremo oculto o vacío no se escribe', () => {
    const a = makeRect({ x: 0, y: 0 }, 2, 1)
    const t = makeText({ x: 4, y: 0 }, ' ')
    const k = makeConnector(a.id, t.id)
    k.style.arrowEnd = 'latex'
    expect(exportTikz(docOf([a, t, k]))).not.toContain('Latex')
    t.text = 'B'
    expect(exportTikz(docOf([a, t, k]))).toContain('\\draw[-{Latex}] (n1) -- (n2);')
    expect(exportTikz(docOf([a, t, k]))).toContain('% \\usetikzlibrary{arrows.meta}')
    t.hidden = true
    expect(exportTikz(docOf([a, t, k]))).toContain('  \\draw (-1,-0.5) rectangle (1,0.5);\n\\end')
  })
})
