import { describe, expect, it } from 'vitest'
import { emptyDoc, makeArc, makeDot, makeGrid } from '@/model/defaults'
import { ColorNamer } from './color'
import { renderCode } from './nodes'
import { shapeCode } from './shapes'
import { exportTikz } from './export'

const code = (el: Parameters<typeof shapeCode>[0]): string | null => {
  const c = shapeCode(el, new ColorNamer(), 2)
  return c ? renderCode(c) : null
}

describe('shapes', () => {
  it('arcos: desde su punto inicial, sector y flechas', () => {
    const a = makeArc({ x: 1, y: 1 }, 2, 0, 90)
    expect(code(a)).toBe('\\draw (3,1) arc[start angle=0, end angle=90, radius=2];')
    a.style.arrowEnd = 'stealth'
    const c = shapeCode(a, new ColorNamer(), 2)
    expect(c?.libs).toEqual(['arrows.meta'])
    expect(c && renderCode(c)).toBe('\\draw[-{Stealth}] (3,1) arc[start angle=0, end angle=90, radius=2];')
    const s = { ...makeArc({ x: 0, y: 0 }, 1, 30, 120), sector: true }
    s.style = { ...s.style, fill: '#ff0000', arrowEnd: 'to' }
    expect(code(s)).toBe('\\draw[fill=red] (0,0) -- (0.87,0.5) arc[start angle=30, end angle=120, radius=1] -- cycle;')
    expect(code({ ...a, style: { ...a.style, stroke: null } })).toBeNull()
  })

  it('puntos con y sin etiqueta', () => {
    const d = makeDot({ x: 1, y: 2 })
    expect(code(d)).toBe('\\fill (1,2) circle (1.5pt);')
    d.text = '$A$'
    d.size = 2
    expect(code(d)).toBe('\\fill (1,2) circle (2pt) node[above right] {$A$};')
    expect(code({ ...d, style: { ...d.style, fill: null } })).toBe('\\path (1,2) circle (2pt) node[above right] {$A$};')
    expect(code({ ...d, text: '', style: { ...d.style, fill: null } })).toBeNull()
  })

  it('rejillas: esquinas, step solo si no es 1 y nunca relleno', () => {
    const g = makeGrid({ x: 2, y: 1.5 }, 4, 3)
    expect(code(g)).toBe('\\draw[lightgray, very thin] (0,0) grid (4,3);')
    g.step = 0.5
    g.style.fill = '#0000ff'
    expect(code(g)).toBe('\\draw[lightgray, very thin, step=0.5] (0,0) grid (4,3);')
    expect(code({ ...g, hidden: true })).toBeNull()
  })

  it('exportTikz incluye arcos, puntos y rejillas en orden Z', () => {
    const doc = {
      ...emptyDoc(),
      elements: [makeGrid({ x: 0, y: 0 }, 2, 2), makeArc({ x: 0, y: 0 }, 1, 0, 180), makeDot({ x: 0, y: 0 })]
    }
    expect(exportTikz(doc).split('\n').slice(1, -2)).toEqual([
      '\\begin{tikzpicture}',
      '  \\draw[lightgray, very thin] (-1,-1) grid (1,1);',
      '  \\draw (1,0) arc[start angle=0, end angle=180, radius=1];',
      '  \\fill (0,0) circle (1.5pt);'
    ])
  })
})
