import type { Doc } from '@/model/types'
import { exportTikz } from '@/tikz/export'

/**
 * Documento LaTeX completo que se compila tal cual y da un PDF del tamaño de la figura. Los paquetes y colores que
 * `exportTikz` deja anotados antes de la figura pasan al preámbulo.
 */
export function texDocument(doc: Doc): string {
  const code = exportTikz({ ...doc, settings: { ...doc.settings, header: true } })
  const at = code.indexOf('\\begin{tikzpicture}')
  const preamble = code
    .slice(0, at)
    .trimEnd()
    .split('\n')
    .map((l) => l.replace(/^% /, ''))
  return [
    '\\documentclass[border=2pt]{standalone}',
    '\\usepackage{amsmath,amssymb}',
    ...preamble,
    '\\begin{document}',
    code.slice(at) + '\\end{document}',
    ''
  ].join('\n')
}
