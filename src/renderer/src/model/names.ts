// Nombres de nodo TikZ que el usuario puede poner a rect, elipse y texto: `\node (nombre) ...`.
import type { Element, Id } from './types'
import { tr } from '../../../shared/i18n'

/** Una letra y luego letras, dígitos o `_`: nada que TikZ lea como coordenada, ancla u opción. */
export const NAME_RE = /^[A-Za-z][A-Za-z0-9_]*$/

/** Problema del nombre `name` para el elemento `id`, o null si vale. '' (quitar el nombre) siempre vale. */
export function nameError(elements: Element[], id: Id, name: string): string | null {
  if (name === '') return null
  if (!NAME_RE.test(name)) return tr('Usa letras, números y _ (empieza por letra).')
  if (elements.some((e) => e.id !== id && e.name === name)) return tr('Ya hay otro elemento con ese nombre.')
  return null
}
