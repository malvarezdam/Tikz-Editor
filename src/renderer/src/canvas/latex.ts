import katex from 'katex'

export interface Segment {
  /** true = fórmula (contenido entre `$...$`, sin los dólares) */
  math: boolean
  s: string
}

/**
 * Parte el texto en trozos de texto normal y de fórmula `$...$`.
 * Fuera de fórmula, `\$` es un dólar literal. Dentro, `\$` no cierra la fórmula.
 * Un `$` sin cerrar se trata como texto. Los trozos vacíos se omiten.
 */
export function splitMath(text: string): Segment[] {
  const out: Segment[] = []
  let buf = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\\' && text[i + 1] === '$') {
      buf += '$'
      i += 2
      continue
    }
    if (ch === '$') {
      let j = i + 1
      while (j < text.length && text[j] !== '$') j += text[j] === '\\' ? 2 : 1
      if (j >= text.length) {
        buf += text.slice(i)
        break
      }
      if (buf !== '') out.push({ math: false, s: buf })
      buf = ''
      const m = text.slice(i + 1, j)
      if (m !== '') out.push({ math: true, s: m })
      i = j + 1
      continue
    }
    buf += ch
    i++
  }
  if (buf !== '') out.push({ math: false, s: buf })
  return out
}

/** ¿Tiene alguna fórmula? Si no, el lienzo lo dibuja como `<text>` de SVG. */
export function hasMath(text: string): boolean {
  return splitMath(text).some((seg) => seg.math)
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** HTML del texto: fórmulas con KaTeX (un error se muestra en rojo, no lanza), el resto escapado y con `<br>` entre líneas. */
export function renderLabel(text: string): string {
  return splitMath(text)
    .map((seg) =>
      seg.math
        ? katex.renderToString(seg.s, { throwOnError: false, output: 'html' })
        : escapeHtml(seg.s).replaceAll('\n', '<br>')
    )
    .join('')
}
