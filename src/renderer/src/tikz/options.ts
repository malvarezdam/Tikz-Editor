import type { Dash, FontSize, Style } from '@/model/types'
import { LINE_WIDTHS } from '@/model/palette'
import { fmt } from './fmt'
import type { ColorNamer } from './color'

/** Grosor por defecto de TikZ (`thin`), en pt: no se escribe. */
export const DEFAULT_WIDTH_PT = 0.4
const BLACK = '#000000'

const DASH_OPT: Record<Dash, string | null> = {
  solid: null,
  dashed: 'dashed',
  dotted: 'dotted',
  dashdot: 'dash dot'
}

function isBlack(hex: string): boolean {
  return hex.toLowerCase() === BLACK
}

/** Grosor y guiones del trazo, omitiendo los valores por defecto. Grosores con nombre si coinciden. */
export function strokeOptions(style: Style, decimals: number): string[] {
  const out: string[] = []
  if (style.lineWidth !== DEFAULT_WIDTH_PT) {
    const named = LINE_WIDTHS.find((w) => w.pt === style.lineWidth)
    out.push(named ? named.name : `line width=${fmt(style.lineWidth, decimals)}pt`)
  }
  const dash = DASH_OPT[style.dash]
  if (dash) out.push(dash)
  return out
}

export type PathCmd = '\\draw' | '\\fill' | '\\path'

export interface PathStyle {
  cmd: PathCmd
  opts: string[]
}

/**
 * Comando y opciones de un camino (`\draw`, `\fill` o `\path`) según el estilo.
 * Con trazo: `\draw[color, fill=…, grosor, guiones, opacity]` (el negro no se escribe).
 * Solo relleno: `\fill[color, opacity]`. Sin trazo ni relleno: `\path` sin opciones de color.
 */
export function pathStyle(style: Style, colors: ColorNamer, decimals: number): PathStyle {
  const opts: string[] = []
  let cmd: PathCmd
  if (style.stroke !== null) {
    cmd = '\\draw'
    if (!isBlack(style.stroke)) opts.push(colors.name(style.stroke))
    if (style.fill !== null) opts.push(`fill=${colors.name(style.fill)}`)
    opts.push(...strokeOptions(style, decimals))
  } else if (style.fill !== null) {
    cmd = '\\fill'
    if (!isBlack(style.fill)) opts.push(colors.name(style.fill))
  } else {
    cmd = '\\path'
  }
  if (style.opacity !== 1) opts.push(`opacity=${fmt(style.opacity, decimals)}`)
  return { cmd, opts }
}

/**
 * Opciones de estilo de un `\node`. Con `shape` = true (rect/elipse) incluye borde y relleno:
 * `draw` o `draw=color`, `fill=…`, grosor y guiones. Siempre: `text=…` si no es negro,
 * `font=\tamaño` si no es normalsize y `opacity` si no es 1.
 */
export function nodeStyle(
  style: Style,
  fontSize: FontSize,
  shape: boolean,
  colors: ColorNamer,
  decimals: number
): string[] {
  const opts: string[] = []
  if (shape) {
    if (style.stroke !== null) opts.push(isBlack(style.stroke) ? 'draw' : `draw=${colors.name(style.stroke)}`)
    if (style.fill !== null) opts.push(`fill=${colors.name(style.fill)}`)
    if (style.stroke !== null) opts.push(...strokeOptions(style, decimals))
  }
  if (!isBlack(style.textColor)) opts.push(`text=${colors.name(style.textColor)}`)
  if (fontSize !== 'normalsize') opts.push(`font=\\${fontSize}`)
  if (style.opacity !== 1) opts.push(`opacity=${fmt(style.opacity, decimals)}`)
  return opts
}
