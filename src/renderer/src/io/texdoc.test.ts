import { expect, it } from 'vitest'
import { emptyDoc, makeAxis, makeEllipse } from '@/model/defaults'
import { texDocument } from './texdoc'

it('documento completo, con paquetes, librerías y colores en el preámbulo', () => {
  const e = { ...makeEllipse({ x: 0, y: 0 }, 2, 1), text: 'a' }
  e.style = { ...e.style, stroke: '#123456' }
  const tex = texDocument({ ...emptyDoc(), elements: [e, makeAxis({ x: 0, y: 0 }, 6, 4)] })
  const [pre, body] = tex.split('\\begin{document}\n')
  expect(pre).toBe(`\\documentclass[border=2pt]{standalone}
\\usepackage{amsmath,amssymb}
\\usepackage{tikz}
\\usepackage{pgfplots}
\\pgfplotsset{compat=1.18}
\\usetikzlibrary{shapes.geometric}
\\definecolor{c1}{HTML}{123456}
`)
  expect(body.startsWith('\\begin{tikzpicture}')).toBe(true)
  expect(body.endsWith('\\end{tikzpicture}\n\\end{document}\n')).toBe(true)
})
