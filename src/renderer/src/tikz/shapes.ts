import type { ArcElement, DotElement, GridElement } from '@/model/types'
import { gridBox, polar } from '@/model/miscgeom'
import { fmt, fmtPoint } from './fmt'
import type { ColorNamer } from './color'
import { pathStyle } from './options'
import type { ElementCode } from './nodes'
import { arrowOption, labelNode } from './paths'

/**
 * Código de un arco, un punto o una rejilla. Devuelve null si está oculto o si no dibuja nada.
 * - arco: `\draw (2,0) arc[start angle=0, end angle=90, radius=2];` — empieza en su punto inicial.
 *   Sector: `\draw (0,0) -- (2,0) arc[...] -- cycle;` (sin flechas).
 * - punto: `\fill (1,2) circle (1.5pt);` con etiqueta ` node[above right] {A}` si tiene texto.
 * - rejilla: `\draw[lightgray, very thin] (0,0) grid (4,3);` con `step=` si no es 1 (la rejilla nunca se rellena).
 */
export function shapeCode(
  el: ArcElement | DotElement | GridElement,
  colors: ColorNamer,
  decimals: number
): ElementCode | null {
  if (el.hidden) return null
  const d = decimals
  if (el.type === 'arc') {
    const ps = pathStyle(el.style, colors, d)
    if (ps.cmd === '\\path') return null
    const start = fmtPoint(polar(el.center, el.r, el.start), d)
    const arc = `arc[start angle=${fmt(el.start, d)}, end angle=${fmt(el.end, d)}, radius=${fmt(el.r, d)}]`
    const body = el.sector ? ` ${fmtPoint(el.center, d)} -- ${start} ${arc} -- cycle;` : ` ${start} ${arc};`
    const arrow =
      el.sector || el.style.stroke === null
        ? { opt: null, lib: null }
        : arrowOption(el.style.arrowStart, el.style.arrowEnd)
    return {
      cmd: ps.cmd,
      style: arrow.opt ? [arrow.opt, ...ps.opts] : ps.opts,
      geom: [],
      body,
      libs: arrow.lib ? [arrow.lib] : []
    }
  }
  if (el.type === 'dot') {
    const ps = pathStyle(el.style, colors, d)
    const label = labelNode(el, colors, 'above right')
    if (ps.cmd === '\\path' && label === '') return null
    return {
      cmd: ps.cmd,
      style: ps.opts,
      geom: [],
      body: ` ${fmtPoint(el.pos, d)} circle (${fmt(el.size, d)}pt)${label};`,
      libs: []
    }
  }
  const ps = pathStyle({ ...el.style, fill: null }, colors, d)
  if (ps.cmd === '\\path') return null
  const b = gridBox(el)
  return {
    cmd: ps.cmd,
    style: ps.opts,
    geom: el.step === 1 ? [] : [`step=${fmt(el.step, d)}`],
    body: ` ${fmtPoint({ x: b.minX, y: b.minY }, d)} grid ${fmtPoint({ x: b.maxX, y: b.maxY }, d)};`,
    libs: []
  }
}
