import { create } from 'zustand'
import type { Element } from '@/model/types'
import { useDoc } from './doc'
import { useUi } from './ui'

/** Pasos de deshacer que se guardan como máximo. */
export const HISTORY_LIMIT = 100
/** Cambios con la misma etiqueta separados por menos de esto (ms) forman un solo paso. */
export const MERGE_MS = 1000

interface HistoryState {
  /** Instantáneas de `doc.elements` anteriores a cada paso; la última es la más reciente. */
  past: Element[][]
  /** Instantáneas deshechas, para rehacer; la última es la próxima a rehacer. */
  future: Element[][]
  lastTag: string | null
  lastTime: number
  /** Registra un paso si `doc.elements` cambió respecto de `before`. `tag` agrupa cambios seguidos. */
  commit: (before: Element[], tag?: string, now?: number) => void
  undo: () => void
  redo: () => void
  clear: () => void
}

/** Pone `elements` en el documento y quita de la selección los ids que ya no existen. */
function restore(elements: Element[]): void {
  const doc = useDoc.getState()
  doc.setDoc({ ...doc.doc, elements })
  const ids = new Set(elements.map((el) => el.id))
  const ui = useUi.getState()
  ui.select(ui.selection.filter((id) => ids.has(id)))
}

export const useHistory = create<HistoryState>()((set, get) => ({
  past: [],
  future: [],
  lastTag: null,
  lastTime: 0,
  commit: (before, tag, now = Date.now()) => {
    if (useDoc.getState().doc.elements === before) return
    const s = get()
    const merge = tag !== undefined && tag === s.lastTag && now - s.lastTime < MERGE_MS && s.past.length > 0
    set({
      past: merge ? s.past : [...s.past, before].slice(-HISTORY_LIMIT),
      future: [],
      lastTag: tag ?? null,
      lastTime: now
    })
  },
  undo: () => {
    const s = get()
    if (s.past.length === 0) return
    const current = useDoc.getState().doc.elements
    set({ past: s.past.slice(0, -1), future: [...s.future, current], lastTag: null })
    restore(s.past[s.past.length - 1])
  },
  redo: () => {
    const s = get()
    if (s.future.length === 0) return
    const current = useDoc.getState().doc.elements
    set({ past: [...s.past, current], future: s.future.slice(0, -1), lastTag: null })
    restore(s.future[s.future.length - 1])
  },
  clear: () => set({ past: [], future: [], lastTag: null, lastTime: 0 })
}))

/** Ejecuta `fn` (que cambia el documento) y lo registra como un paso de deshacer. */
export function record(fn: () => void, tag?: string): void {
  const before = useDoc.getState().doc.elements
  fn()
  useHistory.getState().commit(before, tag)
}
