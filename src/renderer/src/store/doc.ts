import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { Doc, Element, Id } from '@/model/types'
import { emptyDoc, newId } from '@/model/defaults'
import { translate } from '@/model/geom'

export type ZOrder = 'front' | 'back' | 'forward' | 'backward'

/**
 * Copias con id nuevo, sin `name`, desplazadas (dx, dy). `src` no se modifica.
 * Un conector solo se copia si sus dos extremos están en `src`, y apunta a las copias de ellos.
 * Los grupos se copian como grupos nuevos (las copias no se mezclan con el grupo original).
 */
export function cloneElements(src: Element[], dx: number, dy: number): Element[] {
  const ids = new Map<Id, Id>()
  for (const el of src) ids.set(el.id, newId())
  const groups = new Map<string, string>()
  for (const el of src) if (el.group && !groups.has(el.group)) groups.set(el.group, `g${newId()}`)
  const out: Element[] = []
  for (const el of src) {
    const c = structuredClone(el)
    c.id = ids.get(el.id)!
    delete c.name
    if (c.group) c.group = groups.get(c.group)
    if (c.type === 'connector') {
      const from = ids.get(c.from)
      const to = ids.get(c.to)
      if (!from || !to) continue
      c.from = from
      c.to = to
    }
    translate(c, dx, dy)
    out.push(c)
  }
  return out
}

/** Nuevo orden del array (no muta `list`). front/back: todos al final/principio; forward/backward: un puesto. */
export function reorderList<T extends { id: Id }>(list: T[], ids: Set<Id>, mode: ZOrder): T[] {
  const sel = list.filter((el) => ids.has(el.id))
  const rest = list.filter((el) => !ids.has(el.id))
  if (mode === 'front') return [...rest, ...sel]
  if (mode === 'back') return [...sel, ...rest]
  const out = [...list]
  if (mode === 'forward') {
    for (let i = out.length - 2; i >= 0; i--) {
      if (ids.has(out[i].id) && !ids.has(out[i + 1].id)) [out[i], out[i + 1]] = [out[i + 1], out[i]]
    }
  } else {
    for (let i = 1; i < out.length; i++) {
      if (ids.has(out[i].id) && !ids.has(out[i - 1].id)) [out[i], out[i - 1]] = [out[i - 1], out[i]]
    }
  }
  return out
}

interface DocState {
  doc: Doc
  setDoc: (doc: Doc) => void
  addElement: (el: Element) => void
  /** Modifica un elemento mutando el borrador de immer dentro de `recipe`. Id inexistente: no hace nada. */
  updateElement: (id: Id, recipe: (el: Element) => void) => void
  /** Borra los indicados y los conectores que se quedarían sin uno de sus extremos. */
  removeElements: (ids: Id[]) => void
  /** Desplaza los elementos indicados (los bloqueados no se mueven). dx = dy = 0: no hace nada. */
  moveElements: (ids: Id[], dx: number, dy: number) => void
  /** Añade elementos al final (encima de todo). */
  insertElements: (els: Element[]) => void
  /** Duplica los indicados desplazados (dx, dy); devuelve los ids nuevos en orden. */
  duplicateElements: (ids: Id[], dx: number, dy: number) => Id[]
  reorder: (ids: Id[], mode: ZOrder) => void
  /** Pone los indicados en un grupo nuevo (sustituye los grupos que tuvieran). Menos de 2: no hace nada. */
  groupElements: (ids: Id[]) => void
  /** Quita del grupo a los indicados. */
  ungroupElements: (ids: Id[]) => void
}

export const useDoc = create<DocState>()(
  immer((set, get) => ({
    doc: emptyDoc(),
    setDoc: (doc) =>
      set((s) => {
        s.doc = doc
      }),
    addElement: (el) =>
      set((s) => {
        s.doc.elements.push(el)
      }),
    updateElement: (id, recipe) =>
      set((s) => {
        const el = s.doc.elements.find((e) => e.id === id)
        if (el) recipe(el as Element)
      }),
    removeElements: (ids) =>
      set((s) => {
        const del = new Set(ids)
        s.doc.elements = s.doc.elements.filter(
          (e) => !del.has(e.id) && !(e.type === 'connector' && (del.has(e.from) || del.has(e.to)))
        )
      }),
    moveElements: (ids, dx, dy) => {
      if (dx === 0 && dy === 0) return
      set((s) => {
        const move = new Set(ids)
        for (const el of s.doc.elements) {
          if (move.has(el.id) && !el.locked) translate(el as Element, dx, dy)
        }
      })
    },
    insertElements: (els) =>
      set((s) => {
        s.doc.elements.push(...els)
      }),
    duplicateElements: (ids, dx, dy) => {
      const src = get().doc.elements.filter((el) => ids.includes(el.id))
      const copies = cloneElements(src, dx, dy)
      set((s) => {
        s.doc.elements.push(...copies)
      })
      return copies.map((c) => c.id)
    },
    reorder: (ids, mode) =>
      set((s) => {
        s.doc.elements = reorderList(s.doc.elements, new Set(ids), mode)
      }),
    groupElements: (ids) => {
      const sel = new Set(ids)
      if (get().doc.elements.filter((e) => sel.has(e.id)).length < 2) return
      const g = `g${newId()}`
      set((s) => {
        for (const el of s.doc.elements) if (sel.has(el.id)) el.group = g
      })
    },
    ungroupElements: (ids) =>
      set((s) => {
        const sel = new Set(ids)
        for (const el of s.doc.elements) if (sel.has(el.id)) delete el.group
      })
  }))
)

export function getElement(id: Id): Element | undefined {
  return useDoc.getState().doc.elements.find((e) => e.id === id)
}
