import type { RawElement } from '@/model/types'
import { fmt, fmtPoint } from './fmt'
import type { ElementCode } from './nodes'

/** Un bloque sin convertir sale con su código intacto; si se ha movido, dentro de un `scope` desplazado. */
export function rawCode(el: RawElement, decimals: number, scale = 1): ElementCode | null {
  const code = el.code.trim()
  if (el.hidden || code === '') return null
  const moved = fmt(el.shift.x, decimals) !== '0' || fmt(el.shift.y, decimals) !== '0'
  // `el.shift` ya viene a escala; el código, no.
  const opts = [
    ...(moved ? [`shift={${fmtPoint(el.shift, decimals)}}`] : []),
    ...(scale !== 1 ? [`scale=${fmt(scale, 4)}`] : [])
  ]
  const body =
    opts.length > 0 ? `\\begin{scope}[${opts.join(', ')}]\n  ${code.replaceAll('\n', '\n  ')}\n\\end{scope}` : code
  const uses = /\\(begin\{(axis|\w+axis)\}|addplot|pgfplotsset)/.test(code)
  const extra = [/polaraxis/.test(code) ? 'polar' : '', /fill between/.test(code) ? 'fillbetween' : '']
  const pgfplots = uses ? extra.filter((l) => l !== '') : undefined
  return { cmd: '', style: [], geom: [], body, libs: el.libs, pgfplots }
}
