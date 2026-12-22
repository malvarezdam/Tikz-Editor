import type {
  ArrowTip,
  ConnectorElement,
  ConnectorRoute,
  CurveElement,
  FontSize,
  Id,
  LineElement,
  Style
} from '@/model/types'
import { fmtPoint, texText } from './fmt'
import type { ColorNamer } from './color'
import { pathStyle } from './options'
import type { ElementCode } from './nodes'

const TIP_NAME: Record<Exclude<ArrowTip, 'none'>, string> = {
  stealth: 'Stealth',
  latex: 'Latex',
  to: 'To',
  bar: 'Bar',
  circle: 'Circle'
}

/** Operación TikZ de cada recorrido de conector. */
const ROUTE_OP: Record<ConnectorRoute, string> = {
  straight: '--',
  hv: '-|',
  vh: '|-',
  'bend left': 'to[bend left]',
  'bend right': 'to[bend right]'
}

/**
 * Opción de puntas de flecha. Si solo hay puntas `to` (o ninguna) se usa la forma corta sin librería:
 * `->`, `<-`, `<->`. Con otras puntas: arrows.meta, p. ej. `-{Stealth}` o `{Bar}-{Latex}`.
 * Sin puntas: opt = null.
 */
export function arrowOption(start: ArrowTip, end: ArrowTip): { opt: string | null; lib: string | null } {
  if (start === 'none' && end === 'none') return { opt: null, lib: null }
  if ((start === 'none' || start === 'to') && (end === 'none' || end === 'to')) {
    return { opt: `${start === 'to' ? '<' : ''}-${end === 'to' ? '>' : ''}`, lib: null }
  }
  const tip = (t: ArrowTip): string => (t === 'none' ? '' : `{${TIP_NAME[t]}}`)
  return { opt: `${tip(start)}-${tip(end)}`, lib: 'arrows.meta' }
}

/**
 * Nodo de etiqueta dentro del camino: ` node[above] {texto}` (o la posición `pos`), con `text=`, `font=` y
 * `align=center` solo si hacen falta. Sin texto: ''. Lo usa también tikz/shapes.ts (puntos).
 */
export function labelNode(
  el: { text: string; fontSize: FontSize; style: Style },
  colors: ColorNamer,
  pos = 'above'
): string {
  const label = texText(el.text)
  if (label === '') return ''
  const opts = [pos]
  // La etiqueta hereda el color del camino (`\draw[red] … node {a}` sale en rojo).
  const inherited = el.style.stroke ?? el.style.fill ?? '#000000'
  if (el.style.textColor.toLowerCase() !== inherited.toLowerCase()) opts.push(`text=${colors.name(el.style.textColor)}`)
  if (el.fontSize !== 'normalsize') opts.push(`font=\\${el.fontSize}`)
  if (el.text.trim().includes('\n')) opts.push('align=center')
  return ` node[${opts.join(', ')}] {${label}}`
}

/**
 * Código de una línea, curva o conector (la etiqueta va en el primer tramo / en el punto medio).
 * - línea: `\draw (0,0) -- (1,1) -- (2,0);` (cerrada: `-- cycle`, sin flechas)
 * - curva: `\draw (0,0) .. controls (1,1) and (2,1) .. (3,0);`
 * - conector: `\draw[->] (n1) -- (n2);` con `-|`, `|-` o `to[bend left]`; `names` da el nombre TikZ de cada extremo.
 * Devuelve null si está oculto, si no dibuja nada (sin trazo, sin relleno y sin etiqueta) o si a un conector
 * le falta el nombre de un extremo.
 */
export function pathCode(
  el: LineElement | CurveElement | ConnectorElement,
  names: Map<Id, string>,
  colors: ColorNamer,
  decimals: number
): ElementCode | null {
  if (el.hidden) return null
  const p = (q: { x: number; y: number }): string => fmtPoint(q, decimals)
  let body: string
  if (el.type === 'connector') {
    const a = names.get(el.from)
    const b = names.get(el.to)
    if (!a || !b) return null
    const pin = (s?: string): string => (s ? `-${s}` : '')
    body = ` (${a}${pin(el.fromPin)}) ${ROUTE_OP[el.route]}${labelNode(el, colors)} (${b}${pin(el.toPin)});`
  } else if (el.type === 'curve') {
    body = ` ${p(el.from)} .. controls ${p(el.c1)} and ${p(el.c2)} ..${labelNode(el, colors)} ${p(el.to)};`
  } else {
    const [first, second, ...rest] = el.points.map(p)
    body = ` ${first} --${labelNode(el, colors)} ${second}${rest.map((q) => ` -- ${q}`).join('')}`
    body += el.closed ? ' -- cycle;' : ';'
  }

  const ps = pathStyle(el.style, colors, decimals)
  if (ps.cmd === '\\path' && el.text.trim() === '') return null
  const closed = el.type === 'line' && el.closed
  const arrow =
    closed || el.style.stroke === null ? { opt: null, lib: null } : arrowOption(el.style.arrowStart, el.style.arrowEnd)
  return {
    cmd: ps.cmd,
    style: arrow.opt ? [arrow.opt, ...ps.opts] : ps.opts,
    geom: [],
    body,
    libs: arrow.lib ? [arrow.lib] : []
  }
}
