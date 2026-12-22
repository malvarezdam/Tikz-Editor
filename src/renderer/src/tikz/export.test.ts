import { describe, expect, it } from 'vitest'
import type { Doc, Element } from '@/model/types'
import { emptyDoc, makeEllipse, makeRect, makeText } from '@/model/defaults'
import { exportTikz } from './export'

const docOf = (elements: Element[]): Doc => ({ ...emptyDoc(), elements })

describe('export', () => {
  it('documento vacío', () => {
    expect(exportTikz(emptyDoc())).toBe('% \\usepackage{tikz}\n\\begin{tikzpicture}\n\\end{tikzpicture}\n')
  })

  it('estilos repetidos, colores definidos y librerías', () => {
    const a = makeRect({ x: 1, y: 0.5 }, 2, 1)
    const b = makeRect({ x: 4, y: 0.5 }, 2, 1)
    for (const r of [a, b]) {
      r.style.fill = '#ccccff'
      r.style.lineWidth = 0.8
    }
    const e = makeEllipse({ x: 0, y: 3 }, 1, 0.5)
    e.text = 'A'
    e.style.stroke = '#123456'
    const t = makeText({ x: 0, y: -1 }, 'nota')
    expect(exportTikz(docOf([a, b, e, t]))).toBe(
      [
        '% \\usepackage{tikz}',
        '% \\usetikzlibrary{shapes.geometric}',
        '\\definecolor{c1}{HTML}{123456}',
        '\\begin{tikzpicture}[',
        '  s1/.style={fill=blue!20, thick}',
        ']',
        '  \\draw[s1] (0,0) rectangle (2,1);',
        '  \\draw[s1] (3,0) rectangle (5,1);',
        '  \\node[draw=c1, ellipse, minimum width=2cm, minimum height=1cm] at (0,3) {A};',
        '  \\node at (0,-1) {nota};',
        '\\end{tikzpicture}',
        ''
      ].join('\n')
    )
  })

  it('determinista y respeta decimals', () => {
    const doc = docOf([makeRect({ x: 0.333, y: 0 }, 1, 1)])
    expect(exportTikz(doc)).toBe(exportTikz(doc))
    doc.settings = { ...doc.settings, decimals: 1 }
    expect(exportTikz(doc)).toContain('\\draw (-0.2,-0.5) rectangle (0.8,0.5);')
  })
})
