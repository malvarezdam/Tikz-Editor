import type { SymbolElement } from '@/model/types'
import { labelSpot, symbolDef } from '@/symbols/symbol'
import { SYMBOLS, type SymbolDef } from '@/symbols/library'
import { tikzPath, tikzPoint } from '@/symbols/shape'
import type { ColorNamer } from './color'
import { fmt, fmtPoint, texText } from './fmt'
import type { ElementCode } from './nodes'
import { pathStyle } from './options'

/** Trazos de un símbolo en TikZ. `fill=.` es el color actual: el del trazo. */
function picBody(s: SymbolDef): string {
  const texts = (s.texts ?? []).map(
    ([x, y, t, size]) => `\\node${size ? `[font=\\${size}]` : ''} at ${tikzPoint(x, y)} {${t}};`
  )
  return [
    s.body && `\\draw[pic actions] ${tikzPath(s.body)};`,
    s.draw && `\\draw ${tikzPath(s.draw)};`,
    s.solid && `\\fill[fill=.] ${tikzPath(s.solid)};`,
    ...texts
  ]
    .filter(Boolean)
    .join(' ')
}

/** Definición del `\pic`; con `pins`, también sus terminales: `(nombre-terminal)`. */
export function picDef(id: string, pins: boolean): string {
  const s = SYMBOLS.get(id)!
  const coords = Object.entries(s.pins).map(([k, [x, y]]) => `${tikzPoint(x, y)} coordinate (-${k})`)
  return `${id}/.pic={${picBody(s)}${pins ? ` \\path ${coords.join(' ')};` : ''}}`
}

/** ¿Es `code` la definición de la aplicación para el símbolo `id`? */
export function isOwnPic(id: string, code: string): boolean {
  if (!SYMBOLS.has(id)) return false
  // Sin contar espacios ni ceros a la izquierda (`0.5` = `.5`).
  const bare = (s: string): string => s.replace(/\s+/g, '').replace(/(?<![\d.])0+(?=\.\d)/g, '')
  return bare(code).startsWith(bare(picBody(SYMBOLS.get(id)!)))
}

/** `\pic[opciones] (nombre) at (x,y) {símbolo};`, con su etiqueta como nodo a un lado. */
export function symbolCode(
  el: SymbolElement,
  name: string | undefined,
  colors: ColorNamer,
  decimals: number
): ElementCode | null {
  if (el.hidden) return null
  const s = symbolDef(el)
  const kx = fmt(el.w / s.w, 3)
  const ky = fmt(el.h / s.h, 3)
  const geom: string[] = []
  if (el.rotate) geom.push(`rotate=${fmt(el.rotate, decimals)}`)
  if (kx === ky && !el.flip) {
    if (kx !== '1') geom.push(`scale=${kx}`)
  } else {
    if (el.flip || kx !== '1') geom.push(`xscale=${el.flip ? '-' : ''}${kx}`)
    if (ky !== '1') geom.push(`yscale=${ky}`)
  }
  const style = pathStyle({ ...el.style, stroke: el.style.stroke ?? '#000000' }, colors, decimals).opts
  const text = texText(el.text)
  let label = ''
  if (text !== '') {
    const { at, out } = labelSpot(el)
    const opts = out === '' ? [] : [out]
    if (el.style.textColor !== '#000000') opts.push(`text=${colors.name(el.style.textColor)}`)
    if (el.fontSize !== 'normalsize') opts.push(`font=\\${el.fontSize}`)
    if (el.text.trim().includes('\n')) opts.push('align=center')
    label = ` node${opts.length > 0 ? `[${opts.join(', ')}]` : ''} at ${fmtPoint(at, decimals)} {${text}}`
  }
  return {
    cmd: '\\pic',
    style,
    geom,
    body: `${name ? ` (${name})` : ''} at ${fmtPoint(el.center, decimals)} {${el.symbol}}${label};`,
    libs: []
  }
}
