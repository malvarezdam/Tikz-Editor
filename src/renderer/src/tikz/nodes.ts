import type { Element } from '@/model/types'
import { fmt, fmtPoint, texText } from './fmt'
import type { ColorNamer } from './color'
import { nodeStyle, pathStyle } from './options'

/** Código de un elemento, en piezas para poder sacar estilos comunes (`sN/.style`). */
export interface ElementCode {
  /** `\draw`, `\fill`, `\path` o `\node` */
  cmd: string
  /** Opciones de aspecto: las que pueden compartirse en un estilo. */
  style: string[]
  /** Opciones propias de este elemento (tamaños, anclaje, align): nunca van a un estilo. */
  geom: string[]
  /** Lo que va tras las opciones, terminado en `;`. Ej.: ` (0,0) rectangle (2,1);` */
  body: string
  /** Librerías TikZ que necesita, p. ej. `shapes.geometric`. */
  libs: string[]
  /** Necesita el paquete pgfplots. */
  pgfplots?: string[]
}

/**
 * Código de un elemento. Devuelve null si no se exporta: oculto, texto vacío, o forma sin trazo,
 * sin relleno y sin texto.
 * - rect/elipse con texto o con `name` → `\node` (rect: `rounded corners`; elipse: forma `ellipse`, o `circle`).
 * - rect/elipse sin texto → camino: `rectangle`, `circle` (rx = ry) o `ellipse`.
 * - image → `\node[inner sep=0]` con `\includegraphics`; el alto solo si no guarda la proporción.
 * - text → `\node` con `anchor` si no es center.
 */
export function elementCode(el: Element, colors: ColorNamer, decimals: number): ElementCode | null {
  if (el.hidden) return null
  // Líneas, curvas y conectores se exportan en tikz/paths.ts; arcos, puntos y rejillas, en tikz/shapes.ts.
  if (el.type !== 'rect' && el.type !== 'ellipse' && el.type !== 'text' && el.type !== 'image') return null
  const d = decimals
  const cm = (v: number): string => `${fmt(v, d)}cm`
  const name = el.name ? ` (${el.name})` : ''
  if (el.type === 'image') {
    const size = [`width=${cm(el.w)}`, ...(el.keep ? [] : [`height=${cm(el.h)}`])]
    return {
      cmd: '\\node',
      style: nodeStyle({ ...el.style, textColor: '#000000' }, 'normalsize', true, colors, d),
      geom: ['inner sep=0', ...(el.rotate ? [`rotate=${fmt(el.rotate, d)}`] : [])],
      body: `${name} at ${fmtPoint(el.center, d)} {\\includegraphics[${size.join(', ')}]{${el.file}}};`,
      libs: []
    }
  }
  const label = texText(el.text)
  const align = el.text.trim().includes('\n') ? ['align=center'] : []
  // Giro de un nodo: `rotate=` (TikZ gira el nodo, texto incluido, alrededor de su anclaje).
  const rot = el.rotate ? [`rotate=${fmt(el.rotate, d)}`] : []

  if (el.type === 'text') {
    if (label === '') return null
    const geom = el.anchor === 'center' ? [] : [`anchor=${el.anchor}`]
    return {
      cmd: '\\node',
      style: nodeStyle(el.style, el.fontSize, false, colors, d),
      geom: [...geom, ...align, ...rot],
      body: `${name} at ${fmtPoint(el.pos, d)} {${label}};`,
      libs: []
    }
  }

  const w = el.type === 'rect' ? el.w : 2 * el.rx
  const h = el.type === 'rect' ? el.h : 2 * el.ry

  if (label !== '' || el.name) {
    const style = nodeStyle(el.style, el.fontSize, true, colors, d)
    // Un círculo como `ellipse` se deformaría si LaTeX necesita más alto que ancho para el texto.
    const round = el.type === 'ellipse' && fmt(w, d) === fmt(h, d)
    if (el.type === 'ellipse') style.push(round ? 'circle' : 'ellipse')
    else if (el.radius > 0) style.push(`rounded corners=${cm(el.radius)}`)
    return {
      cmd: '\\node',
      style,
      geom: [
        ...(round ? [`minimum size=${cm(w)}`] : [`minimum width=${cm(w)}`, `minimum height=${cm(h)}`]),
        ...align,
        ...rot
      ],
      body: `${name} at ${fmtPoint(el.center, d)} {${label}};`,
      libs: el.type === 'ellipse' && !round ? ['shapes.geometric'] : []
    }
  }

  const ps = pathStyle(el.style, colors, d)
  if (ps.cmd === '\\path') return null
  const style = [...ps.opts]
  let body: string
  if (el.type === 'rect') {
    if (el.radius > 0) style.push(`rounded corners=${cm(el.radius)}`)
    const a = { x: el.center.x - el.w / 2, y: el.center.y - el.h / 2 }
    const b = { x: el.center.x + el.w / 2, y: el.center.y + el.h / 2 }
    body = ` ${fmtPoint(a, d)} rectangle ${fmtPoint(b, d)};`
  } else if (el.rx === el.ry) {
    body = ` ${fmtPoint(el.center, d)} circle (${fmt(el.rx, d)});`
  } else {
    body = ` ${fmtPoint(el.center, d)} ellipse (${fmt(el.rx, d)} and ${fmt(el.ry, d)});`
  }
  // Figura girada: `rotate around` su centro (un círculo girado es el mismo círculo).
  const turned = el.rotate && !(el.type === 'ellipse' && el.rx === el.ry)
  const geom = turned ? [`rotate around={${fmt(el.rotate!, d)}:${fmtPoint(el.center, d)}}`] : []
  return { cmd: ps.cmd, style, geom, body, libs: [] }
}

/** Una línea de código. Con `styleName`, las opciones de estilo se sustituyen por ese nombre. */
export function renderCode(code: ElementCode, styleName?: string): string {
  const opts = [...(styleName ? [styleName] : code.style), ...code.geom]
  return `${code.cmd}${opts.length > 0 ? `[${opts.join(', ')}]` : ''}${code.body}`
}
