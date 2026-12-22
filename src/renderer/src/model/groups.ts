// Grupos: los elementos con el mismo `group` se seleccionan, mueven y alinean juntos. Lógica pura.
import type { Element, Id } from './types'

/** Ids de los elementos del grupo de `id`, en orden del array. Sin grupo (o id inexistente): [id]. */
export function groupMembers(elements: Element[], id: Id): Id[] {
  const g = elements.find((e) => e.id === id)?.group
  if (!g) return [id]
  return elements.filter((e) => e.group === g).map((e) => e.id)
}

/** Los ids indicados más todos los miembros de sus grupos, en orden del array. Ids inexistentes se descartan. */
export function expandGroups(elements: Element[], ids: Id[]): Id[] {
  const set = new Set(ids)
  const groups = new Set(elements.filter((e) => set.has(e.id) && e.group).map((e) => e.group))
  return elements.filter((e) => set.has(e.id) || (e.group !== undefined && groups.has(e.group))).map((e) => e.id)
}

/**
 * Unidades que se alinean o distribuyen como un bloque: cada grupo es una unidad y cada elemento sin grupo, otra.
 * Solo cuenta los ids indicados; ignora conectores (se mueven con sus extremos) y elementos bloqueados u ocultos.
 * Orden: el de la primera aparición en el array.
 */
export function selectionUnits(elements: Element[], ids: Id[]): Element[][] {
  const set = new Set(ids)
  const units: Element[][] = []
  const byGroup = new Map<string, Element[]>()
  for (const el of elements) {
    if (!set.has(el.id) || el.type === 'connector' || el.locked || el.hidden) continue
    if (!el.group) {
      units.push([el])
      continue
    }
    const u = byGroup.get(el.group)
    if (u) u.push(el)
    else {
      const nu = [el]
      byGroup.set(el.group, nu)
      units.push(nu)
    }
  }
  return units
}
