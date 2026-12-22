import { useEffect } from 'react'
import type { Element } from '@/model/types'
import { setGeom } from '@/model/props'
import { isPickable, isRotatable } from '@/model/geom'
import { cloneElements, useDoc } from '@/store/doc'
import { useUi } from '@/store/ui'
import { record, useHistory } from '@/store/history'
import { imageFilesOf, insertImages } from '@/io/image'
import { exportTikz } from '@/tikz/export'

/** Desplazamiento (cm) de duplicar y de cada pegado sucesivo. */
const OFFSET = 0.5

/** Portapapeles interno: guarda clones, nunca objetos del store. */
let clipboard: Element[] = []
let pasteCount = 0

function isTyping(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null
  if (!t) return false
  return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable
}

/** Campo donde se escribe: ahí Ctrl+Z es el del navegador. En deslizadores, colores y listas deshace el documento. */
export function isTextField(target: EventTarget | null): boolean {
  if (!isTyping(target)) return false
  const t = target as HTMLElement
  if (t.tagName === 'SELECT') return false
  return !(t instanceof HTMLInputElement && (t.type === 'range' || t.type === 'color'))
}

/** Gira 90° en sentido antihorario un elemento que se pueda girar (MUTA). */
export function turn90(el: Element): void {
  if (isRotatable(el) && !el.locked) setGeom(el, 'rotate', (el.rotate ?? 0) + 90)
}

function onKeyDown(e: KeyboardEvent): void {
  if (isTextField(e.target)) return
  const ui = useUi.getState()
  const doc = useDoc.getState()
  const sel = ui.selection
  const ctrl = e.ctrlKey || e.metaKey
  const key = e.key.toLowerCase()

  if (ctrl && key === 'z' && !e.shiftKey) {
    e.preventDefault()
    useHistory.getState().undo()
    return
  }
  if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) {
    e.preventDefault()
    useHistory.getState().redo()
    return
  }
  if (isTyping(e.target)) return
  const before = doc.doc.elements

  if (ctrl && key === 'a') {
    e.preventDefault()
    ui.select(doc.doc.elements.filter(isPickable).map((el) => el.id))
  } else if (ctrl && (key === 'c' || key === 'x')) {
    if (sel.length === 0) return
    e.preventDefault()
    clipboard = structuredClone(doc.doc.elements.filter((el) => sel.includes(el.id)))
    pasteCount = 0
    // El portapapeles del sistema recibe su código: así una imagen copiada antes ya no es lo último que se copió.
    void navigator.clipboard?.writeText(exportTikz({ ...doc.doc, elements: clipboard })).catch(() => undefined)
    if (key === 'x') {
      doc.removeElements(sel)
      ui.clearSelection()
    }
  } else if (ctrl && key === 'g') {
    // Ctrl+G agrupa la selección; Ctrl+Shift+G la desagrupa.
    e.preventDefault()
    if (e.shiftKey) doc.ungroupElements(sel)
    else doc.groupElements(sel)
  } else if (ctrl && key === 'r') {
    e.preventDefault()
    for (const id of sel) doc.updateElement(id, turn90)
  } else if (ctrl && key === 'd') {
    e.preventDefault()
    if (sel.length > 0) ui.select(doc.duplicateElements(sel, OFFSET, -OFFSET))
  } else if (ctrl && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    if (sel.length === 0) return
    e.preventDefault()
    const up = e.key === 'ArrowUp'
    doc.reorder(sel, e.shiftKey ? (up ? 'front' : 'back') : up ? 'forward' : 'backward')
  } else if (!ctrl && (e.key === 'Delete' || e.key === 'Backspace')) {
    if (sel.length === 0) return
    e.preventDefault()
    doc.removeElements(sel)
    ui.clearSelection()
  } else if (!ctrl && e.key.startsWith('Arrow')) {
    if (sel.length === 0) return
    e.preventDefault()
    const step = e.shiftKey ? 1 : doc.doc.settings.gridStep
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
    const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0
    doc.moveElements(sel, dx, dy)
  } else if (e.key === 'Escape') {
    ui.clearSelection()
  }
  useHistory.getState().commit(before, !ctrl && e.key.startsWith('Arrow') ? 'nudge' : undefined)
}

/** Pegar fuera de un campo de texto: las imágenes del portapapeles o, si no hay, las figuras copiadas. */
function onPaste(e: ClipboardEvent): void {
  if (isTyping(e.target) || useUi.getState().dialog !== null) return
  e.preventDefault()
  if ((e.clipboardData?.files.length ?? 0) > 0) {
    void imageFilesOf(e.clipboardData).then((files) => insertImages(files))
    return
  }
  if (clipboard.length === 0) return
  pasteCount++
  const copies = cloneElements(clipboard, OFFSET * pasteCount, -OFFSET * pasteCount)
  record(() => useDoc.getState().insertElements(copies))
  useUi.getState().select(copies.map((c) => c.id))
}

/** Soltar un archivo fuera del lienzo no hace nada (el navegador lo abriría). */
function onDrag(e: DragEvent): void {
  if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
}

/** Atajos de edición del lienzo. Llamar una sola vez (en Canvas). */
export function useCanvasKeys(): void {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('paste', onPaste)
    window.addEventListener('dragover', onDrag)
    window.addEventListener('drop', onDrag)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('dragover', onDrag)
      window.removeEventListener('drop', onDrag)
    }
  }, [])
}
