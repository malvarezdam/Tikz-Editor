import { describe, expect, it } from 'vitest'
import type { Element, SymbolElement } from '@/model/types'
import { emptyDoc } from '@/model/defaults'
import { exportTikz } from '@/tikz/export'
import { importTikz, type ImportResult } from './toModel'

const ctz = (body: string, opts = ''): ImportResult =>
  importTikz(`\\begin{circuitikz}${opts}\n${body}\n\\end{circuitikz}`)
const symbols = (r: ImportResult): SymbolElement[] => r.elements.filter((e): e is SymbolElement => e.type === 'symbol')
const texts = (r: ImportResult): string[] => r.elements.flatMap((e) => (e.type === 'text' ? [e.text] : []))
const only = (body: string, opts = ''): SymbolElement => {
  const r = ctz(body, opts)
  expect(r.raws).toEqual([])
  expect(symbols(r)).toHaveLength(1)
  return symbols(r)[0]
}

describe('componentes en un tramo', () => {
  it('quedan centrados, girados y con su etiqueta', () => {
    expect(only('\\draw (0,0) to[R=$R_1$] (0,4);')).toMatchObject({
      symbol: 'resistencia',
      center: { x: 0, y: 2 },
      w: 2,
      rotate: 90,
      text: '$R_1$',
      side: 'n'
    })
    expect(only('\\draw (0,0) to[C, l_=$C$] (2,0);').side).toBe('s')
  })

  it('en un tramo corto se encogen', () => {
    expect(only('\\draw (0,0) to[L] (1,0);')).toMatchObject({ w: 1, h: 0.25 })
  })

  it('estilo americano o europeo', () => {
    const v = '\\draw (0,0) to[V=$V$] (2,0);'
    expect(only(v).symbol).toBe('fuente_tension_iec')
    expect(only(v, '[american]')).toMatchObject({ symbol: 'fuente_tension', text: '$V$' })
    expect(only(`\\ctikzset{voltage=american, resistor=european} ${v}`).symbol).toBe('fuente_tension')
    expect(only('\\draw (0,0) to[R] (2,0);', '[european resistors]').symbol).toBe('impedancia')
    const pkg = importTikz(`\\usepackage[americanvoltages]{circuitikz}\\begin{circuitikz}${v}\\end{circuitikz}`)
    expect(symbols(pkg)[0].symbol).toBe('fuente_tension')
  })

  it('unidades', () => {
    expect(only('\\draw (0,0) to[R=5<\\kilo\\ohm>] (2,0);').text).toBe('$5\\,\\mathrm{k}\\Omega$')
    expect(only('\\draw (0,0) to[C=\\SI{2}{\\micro\\farad}] (2,0);').text).toBe('$2\\,\\mu \\mathrm{F}$')
  })

  it('mirror e invert', () => {
    expect(only('\\draw (0,0) to[D, invert, l=$D$] (2,0);')).toMatchObject({ flip: true, side: 'n' })
    // Cabeza abajo, pero la etiqueta sigue arriba.
    expect(only('\\draw (0,0) to[pR, mirror, l=$P$] (2,0);')).toMatchObject({ flip: true, rotate: 180, side: 's' })
  })

  it('corrientes y tensiones', () => {
    const arrow = (key: string): number[] => {
      const l = ctz(`\\draw (0,0) to[R, ${key}=$i$] (2,0);`).elements.find((e) => e.type === 'line')!
      return l.type === 'line' ? [Math.sign(l.points[0].x - 1), Math.sign(l.points[1].x - l.points[0].x)] : []
    }
    // [antes o después del componente, sentido]
    expect(['i', 'i>^', 'i<', 'i^<', 'i<_'].map(arrow)).toEqual([
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
      [-1, -1]
    ])
    expect(texts(ctz('\\draw (0,0) to[R, v=$u$] (3,0);', '[american]'))).toEqual(['$+$', '$-$', '$u$'])
    expect(ctz('\\draw (0,0) to[R, v=$u$] (3,0);').elements.some((e) => e.type === 'curve')).toBe(true)
  })

  it('puntos de unión, cables sueltos y tramos abiertos', () => {
    const r = ctz('\\draw (0,0) to[short, *-o] (2,0) to[open] (4,0) -- (5,0);')
    expect(r.elements.map((e) => e.type)).toEqual(['line', 'line', 'dot', 'ellipse'])
  })
})

describe('componentes con patas', () => {
  it('las patas caen en su sitio y los cables se enganchan', () => {
    const r = ctz(
      '\\draw (0,0) node[npn](Q){$Q$};\n\\draw (Q.C) to[R] ++(0,2);\n\\draw (Q.B) -| (-3,-2) node[ground]{};'
    )
    expect(r.raws).toEqual([])
    const [q, load] = symbols(r)
    expect(q).toMatchObject({ symbol: 'npn', name: 'Q', text: '$Q$', side: 'e' })
    expect(load.center.y).toBeCloseTo(1.77, 3)
    const c = r.elements.find((e) => e.type === 'connector')
    expect(c).toMatchObject({ from: q.id, fromPin: 'b', toPin: 'a', route: 'hv' })
  })

  it('anchor, reflejo y puertas de tres entradas', () => {
    const n = only('\\node[not port, anchor=in] at (1,1) {};')
    expect(n.center).toEqual({ x: 1.7, y: 1 })
    expect(only('\\node[npn, xscale=-1] at (0,0) {$Q$};').center.x).toBeCloseTo(0.42)
    expect(only('\\node[and port, number inputs=3] at (0,0) {};').symbol).toBe('and3')
  })
})

describe('lo que no se conoce', () => {
  it('queda como código, con el paquete y las patas que nombra', () => {
    const r = ctz('\\node[npn](Q) at (1,1) {};\n\\draw (Q.C) to[thermistor] ++(0,2);', '[american]')
    expect(r.raws).toHaveLength(1)
    const code = exportTikz({ ...emptyDoc(), elements: r.elements })
    expect(code).toContain('% \\usepackage[siunitx]{circuitikz}')
    expect(code).toContain('\\coordinate (Q-p1) at (1,1.77);')
    expect(code).toContain('\\draw (Q-p1) to[thermistor] ++(0,2);')
  })

  it('sin bloques no hace falta circuitikz', () => {
    const r = ctz('\\draw (0,0) to[R] (2,0);')
    expect(exportTikz({ ...emptyDoc(), elements: r.elements as Element[] })).not.toContain('circuitikz')
  })

  it('un trozo suelto también vale, y un `to` normal no cambia', () => {
    expect(symbols(importTikz('\\draw (0,0) to[R=$R$] (2,0);'))).toHaveLength(1)
    expect(importTikz('\\draw (0,0) to[bend left] (2,0);').elements[0].type).toBe('curve')
  })
})
