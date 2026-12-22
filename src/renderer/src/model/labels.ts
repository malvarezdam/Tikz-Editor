// Nombres que ve el usuario para cada tipo de elemento (panel de propiedades y de capas).
import type { Element } from './types'
import { SYMBOLS } from '@/symbols/library'
import { tr } from '../../../shared/i18n'

export const TYPE_NAMES: Record<Element['type'], string> = {
  rect: tr('Rectángulo'),
  ellipse: tr('Elipse'),
  text: tr('Texto'),
  line: tr('Línea'),
  curve: tr('Curva'),
  connector: tr('Conector'),
  arc: tr('Arco'),
  dot: tr('Punto'),
  grid: tr('Rejilla'),
  func: tr('Función'),
  axis: tr('Ejes'),
  axis3d: tr('Ejes 3D'),
  image: tr('Imagen'),
  symbol: tr('Símbolo'),
  raw: tr('Código TikZ')
}

/** Nombre de un elemento concreto: el de un símbolo es el suyo. */
export function typeName(el: Element): string {
  const symbol = el.type === 'symbol' && SYMBOLS.get(el.symbol)
  return symbol ? tr(symbol.name) : TYPE_NAMES[el.type]
}

/** Largo máximo del detalle de una fila de capas. */
export const LABEL_MAX = 24

/**
 * Texto de la fila de capas: el tipo y, si lo hay, su nombre TikZ o la primera línea de su texto
 * (recortada a LABEL_MAX caracteres con "…"); en una función sin etiqueta, su expresión. Ej.: "Rectángulo: n1", "Texto: Hola", "Rejilla".
 */
export function layerLabel(el: Element): string {
  const base = typeName(el)
  let detail = el.name ?? ''
  if (detail === '' && 'text' in el) detail = el.text.trim().split('\n')[0].trim()
  if ((el.type === 'axis' || el.type === 'axis3d') && detail === '') detail = el.title
  if (el.type === 'image' && detail === '') detail = el.file
  if (el.type === 'raw') detail = el.label
  if (detail === '' && el.type === 'func') detail = el.mode === 'param' ? `(${el.exprX}, ${el.exprY})` : el.exprY
  if (detail === '') return base
  return `${base}: ${detail.length > LABEL_MAX ? `${detail.slice(0, LABEL_MAX - 1)}…` : detail}`
}
