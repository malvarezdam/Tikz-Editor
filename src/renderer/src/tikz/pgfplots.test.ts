import { describe, expect, it } from 'vitest'
import { emptyDoc, makeAxis, makePlot } from '@/model/defaults'
import type { AxisElement, Plot } from '@/model/types'
import { exprToTikz } from '@/math/toTikz'
import { exportTikz } from './export'

const plot = (kind: Plot['kind'], p: Partial<Plot>): Plot => ({ ...makePlot(kind, 0), ...p })
const out = (p: Partial<AxisElement>): string =>
  exportTikz({ ...emptyDoc(), elements: [{ ...makeAxis({ x: 3, y: 2 }, 6, 4), ...p }] })
const plots = (code: string): string[] =>
  code
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('\\add'))

describe('ejes', () => {
  it('por defecto', () => {
    expect(out({})).toBe(`% \\usepackage{tikz}
% \\usepackage{pgfplots}
% \\pgfplotsset{compat=1.18}
\\begin{tikzpicture}
  \\begin{axis}[
    scale only axis, width=6cm, height=4cm,
    xmin=-5, xmax=5, ymin=-2, ymax=2,
    xlabel=$x$, ylabel=$y$
  ]
    \\addplot[blue, thick, samples=50, smooth] {sin(deg(x))};
  \\end{axis}
\\end{tikzpicture}
`)
  })

  it('posición, aspecto y marcas', () => {
    const s = out({
      center: { x: 0, y: 0 },
      lines: 'middle',
      xLabel: 'Tiempo (s)',
      grid: true,
      xTicks: '0, pi',
      yTicks: 'no'
    })
    expect(s).toContain('at={(-3cm,-2cm)}, scale only axis')
    expect(s).toContain(
      'axis lines=middle, xlabel={Tiempo (s)}, ylabel=$y$, grid=major, xtick={0,3.1416}, xticklabels={$0$,$\\pi$}, ytick=\\empty'
    )
  })

  it('datos', () => {
    const points = [
      { x: 0, y: 0.1 + 0.2 },
      { x: 1, y: 2 }
    ]
    const dashed = { ...makePlot('data', 1).style, dash: 'dashed' as const }
    expect(
      plots(
        out({
          plots: [
            plot('data', { points }),
            plot('data', { points, line: false, mark: 'o' }),
            plot('data', { points, style: dashed })
          ]
        })
      )
    ).toEqual([
      '\\addplot[blue, thick, mark=*] coordinates {(0,0.3) (1,2)};',
      '\\addplot[only marks, blue, thick, mark=o] coordinates {(0,0.3) (1,2)};',
      '\\addplot[red, thick, dashed, mark=*, mark options=solid] coordinates {(0,0.3) (1,2)};'
    ])
  })

  it('paramétrica, con el dominio y los puntos comunes en los ejes', () => {
    const s = out({ plots: [plot('param', {}), plot('param', { exprX: '2t' })] })
    expect(s).toContain('domain=0:2*pi, samples=50\n')
    expect(plots(s)).toEqual([
      '\\addplot[blue, thick, variable=t, smooth] ({cos(deg(t))}, {sin(deg(t))});',
      '\\addplot[blue, thick, variable=t, smooth] (2*t, {sin(deg(t))});'
    ])
  })

  it('leyenda: solo cuenta lo que tiene nombre', () => {
    const s = out({
      legendPos: 'south west',
      plots: [plot('y', { exprY: 'x' }), plot('y', { exprY: '1/x', legend: '$1/x$' })]
    })
    expect(s).toContain('legend pos=south west')
    const p = plots(s)
    expect(p.map((l) => l.includes('forget plot') || l.startsWith('\\addlegend'))).toEqual([true, true, false, true])
    expect(p[3]).toBe('\\addlegendentry{$1/x$}')
  })

  it('expresiones en la sintaxis de pgfplots', () => {
    expect(exprToTikz('-x^2 + 1e-7', 'x', 'pgfplots')).toBe('-x^2+1e-7')
    expect(exprToTikz('2*mod(x+1, 3)', 'x', 'pgfplots')).toBe('2*(x+1-3*floor((x+1)/3))')
  })
})
