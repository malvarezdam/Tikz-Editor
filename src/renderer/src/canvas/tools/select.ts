import type { Id } from '@/model/types'

/** Tolerancia de clic en píxeles de pantalla. */
export const HIT_TOL_PX = 4

/**
 * Selección tras un clic.
 * - Sin elemento: con Shift se conserva la selección; sin Shift se vacía.
 * - Con Shift: alterna el elemento.
 * - Sin Shift: si ya estaba seleccionado se conserva todo (para poder arrastrar varios); si no, solo él.
 */
export function clickSelection(current: Id[], hit: Id | null, shift: boolean): Id[] {
  if (hit === null) return shift ? [...current] : []
  if (shift) return current.includes(hit) ? current.filter((id) => id !== hit) : [...current, hit]
  return current.includes(hit) ? [...current] : [hit]
}

/**
 * Selección tras un clic sobre un elemento de un grupo (`hit` = todos sus miembros; si no tiene grupo, solo él).
 * Igual que clickSelection, pero el grupo entra o sale entero:
 * - Con Shift: si ya estaban todos, los quita; si no, añade los que falten.
 * - Sin Shift: si el primero ya estaba seleccionado se conserva todo; si no, solo el grupo.
 */
export function clickGroupSelection(current: Id[], hit: Id[], shift: boolean): Id[] {
  if (hit.length === 0) return shift ? [...current] : []
  if (shift) {
    if (hit.every((id) => current.includes(id))) return current.filter((id) => !hit.includes(id))
    return [...current, ...hit.filter((id) => !current.includes(id))]
  }
  return current.includes(hit[0]) ? [...current] : [...hit]
}

/** Selección tras el recuadro: sin Shift reemplaza; con Shift añade sin repetir. */
export function boxSelection(current: Id[], inBox: Id[], shift: boolean): Id[] {
  if (!shift) return [...inBox]
  const out = [...current]
  for (const id of inBox) if (!out.includes(id)) out.push(id)
  return out
}
