// Órdenes del menú: archivo, vista y edición.
import { useEffect } from 'react'
import type { Command, EditCommand, ExportKind, FileCommand, TextCommand } from '../../../shared/api'
import type { Doc } from '@/model/types'
import { imageAssets } from '@/model/images'
import { fitView, zoomCenter } from '@/canvas/fit'
import { isTextField } from '@/canvas/keys'
import { useDoc } from '@/store/doc'
import { newDoc } from '@/store/prefs'
import { isDirty, UNTITLED, useFile } from '@/store/file'
import { useHistory } from '@/store/history'
import { useUi } from '@/store/ui'
import { parseDoc, serializeDoc } from './file'
import { chooseImages } from './image'
import { pngDocument } from './raster'
import { svgFigure } from './svg'
import { texDocument } from './texdoc'
import { getLang, tr, type Lang } from '../../../shared/i18n'
import { emptyDoc } from '@/model/defaults'

/** Tiempo que se ve un aviso en la barra superior, en ms. */
const NOTICE_MS = 3000
let noticeTimer = 0

export function notice(text: string): void {
  window.clearTimeout(noticeTimer)
  useFile.getState().setNotice(text)
  noticeTimer = window.setTimeout(() => useFile.getState().setNotice(''), NOTICE_MS)
}

/** Pone un documento recién abierto o nuevo: sin historial, sin selección y a la vista. */
function show(doc: Doc, name: string | null): void {
  useUi.getState().setTool('select')
  useUi.getState().clearSelection()
  useDoc.getState().setDoc(doc)
  useHistory.getState().clear()
  useFile.getState().setSaved(name, useDoc.getState().doc)
  fitView()
}

/** Guarda; devuelve false si se cancela. */
async function save(as: boolean): Promise<boolean> {
  const doc = useDoc.getState().doc
  const r = await window.api!.save(serializeDoc(doc), as)
  if (!r) return false
  useFile.getState().setSaved(r.name, doc)
  notice(tr('Guardado'))
  return true
}

/** Antes de perder el documento actual: pregunta si hay cambios. Devuelve false si no hay que seguir. */
async function canDiscard(): Promise<boolean> {
  const { saved, name } = useFile.getState()
  if (!isDirty(useDoc.getState().doc, saved)) return true
  const a = await window.api!.askUnsaved(name ?? UNTITLED)
  return a === 'discard' || (a === 'save' && (await save(false)))
}

/** Abre el dibujo que elija el usuario o, con `requested`, el que ha pulsado en el Explorador. */
async function open(requested = false): Promise<void> {
  if (!(await canDiscard())) return
  const api = window.api!
  const f = await (requested ? api.openRequested() : api.open())
  if (!f) return
  const r = parseDoc(f.text)
  if (!r.ok) {
    await api.showError(tr('No se puede abrir «{0}».', f.name), r.error)
    return
  }
  await api.opened()
  show(r.doc, f.name)
  if (r.skipped > 0)
    await api.showError(
      tr('«{0}» se ha abierto incompleto.', f.name),
      tr('Elementos que no se han podido leer: {0}. Si guardas encima, se perderán del archivo.', r.skipped)
    )
}

/** Recarga la ventana en otro idioma sin perder el dibujo. */
async function changeLang(lang: Lang): Promise<void> {
  const doc = useDoc.getState().doc
  const { name, saved } = useFile.getState()
  await window.api!.setLang(lang, { text: serializeDoc(doc), name, dirty: isDirty(doc, saved) })
}

/** Al arrancar: el dibujo que había antes de cambiar de idioma o, si no, el que se ha abierto con doble clic. */
async function start(): Promise<void> {
  const stash = await window.api!.takeStash()
  if (!stash) return open(true)
  const r = parseDoc(stash.text)
  if (!r.ok) return
  show(r.doc, stash.name)
  if (stash.dirty) useFile.getState().setSaved(stash.name, emptyDoc())
}

/** Exporta el dibujo. `make` da el contenido, o null si no hay nada que se vea. */
async function exportAs(kind: ExportKind, make: (doc: Doc) => Promise<string | Uint8Array | null>): Promise<void> {
  const doc = useDoc.getState().doc
  const content = doc.elements.length === 0 ? null : await make(doc)
  if (content === null) {
    await window.api!.showError(
      tr('No hay nada que exportar.'),
      tr('El dibujo está vacío o no tiene nada que se pueda dibujar.')
    )
    return
  }
  const { files, missing } = imageAssets(doc.elements)
  if (kind === 'tex' && files.some((f) => f.name.toLowerCase().endsWith('.pdf'))) notice(tr('Convirtiendo imágenes…'))
  const r = await window.api!.exportFile(kind, content, kind === 'tex' ? files : [])
  if (!r) return
  const raws = kind === 'tex' ? 0 : doc.elements.filter((e) => e.type === 'raw' && !e.hidden).length
  const warn = [
    raws > 0 ? tr('sin {0} bloques de código TikZ, que no se pueden dibujar', raws) : '',
    missing > 0 ? (missing === 1 ? tr('falta 1 imagen') : tr('faltan {0} imágenes', missing)) : '',
    r.skipped.length > 0 ? tr('no se han copiado: {0}', r.skipped.join(', ')) : ''
  ].filter((w) => w !== '')
  notice(tr('Exportado: {0}{1}', r.name, warn.length > 0 ? ` (${warn.join('; ')})` : ''))
}

const FILE: Record<FileCommand, () => Promise<unknown>> = {
  new: async () => {
    if (!(await canDiscard())) return
    await window.api!.reset()
    show(newDoc(), null)
  },
  open: () => open(),
  openRequested: () => open(true),
  save: () => save(false),
  saveAs: () => save(true),
  exportTex: () => exportAs('tex', async (doc) => texDocument(doc)),
  exportSvg: () => exportAs('svg', async (doc) => (await svgFigure(doc))?.svg ?? null),
  exportPng: async () => useUi.getState().setDialog('png'),
  insertImage: chooseImages,
  close: async () => {
    if (await canDiscard()) window.api!.closeNow()
  }
}

/** Tecla del lienzo que hace lo mismo que cada orden de edición (ver keys.ts). */
const KEYS: Record<Exclude<EditCommand, 'paste'>, KeyboardEventInit> = {
  undo: { key: 'z', ctrlKey: true },
  redo: { key: 'y', ctrlKey: true },
  cut: { key: 'x', ctrlKey: true },
  copy: { key: 'c', ctrlKey: true },
  delete: { key: 'Delete' },
  selectAll: { key: 'a', ctrlKey: true },
  duplicate: { key: 'd', ctrlKey: true },
  rotate: { key: 'r', ctrlKey: true },
  group: { key: 'g', ctrlKey: true },
  ungroup: { key: 'g', ctrlKey: true, shiftKey: true }
}
const TEXT: readonly string[] = ['undo', 'redo', 'cut', 'copy', 'paste', 'delete', 'selectAll'] satisfies TextCommand[]

/** Una orden de archivo cada vez: mientras hay un diálogo abierto, las demás no hacen nada. */
let busy = false

/** Motivo, en palabras, de un error de archivos (llegan como "Error invoking remote method '…': Error: CÓDIGO: …"). */
function reason(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  if (msg.includes('ENOENT')) return tr('La carpeta o el archivo ya no existe.')
  if (/EACCES|EPERM|EROFS/.test(msg))
    return tr('No hay permiso para usar ese archivo o carpeta, o el archivo es de solo lectura.')
  if (msg.includes('EBUSY')) return tr('Otro programa está usando el archivo.')
  if (msg.includes('ENOSPC')) return tr('No queda espacio en el disco.')
  return msg.replace(/^Error invoking remote method '[^']*': (Error: )?/, '')
}

/** Hace una operación con archivos, si no hay otra en marcha; si falla, avisa con el mensaje `what`. */
export async function tryFile(what: string, fn: () => Promise<unknown>): Promise<void> {
  if (busy) return
  busy = true
  try {
    await fn()
  } catch (e) {
    await window.api?.showError(what, reason(e))
  } finally {
    busy = false
  }
}

const FAILED: Partial<Record<FileCommand, string>> = {
  open: tr('No se ha podido abrir el archivo.'),
  openRequested: tr('No se ha podido abrir el archivo.'),
  insertImage: tr('No se ha podido insertar la imagen.')
}

function runFile(cmd: FileCommand): Promise<void> {
  return tryFile(FAILED[cmd] ?? tr('No se ha podido escribir el archivo.'), FILE[cmd])
}

export function insertImageFiles(): void {
  void runFile('insertImage')
}

export function exportPng(dpi: number, transparent: boolean): void {
  void tryFile(tr('No se ha podido exportar la imagen.'), () =>
    exportAs('png', (doc) => pngDocument(doc, dpi, transparent))
  )
}

export function run(cmd: Command): void {
  // Con una ventana interior abierta solo valen las órdenes de su cuadro de texto.
  if (
    useUi.getState().dialog !== null &&
    !(TEXT.includes(cmd) && isTextField(document.activeElement)) &&
    cmd !== 'close' &&
    !cmd.startsWith('lang:')
  )
    return
  if (cmd in FILE) void runFile(cmd as FileCommand)
  else if (cmd === 'import' || cmd === 'settings' || cmd === 'help') useUi.getState().setDialog(cmd)
  else if (cmd === 'lang:es' || cmd === 'lang:en') {
    const lang = cmd === 'lang:es' ? 'es' : 'en'
    if (lang !== getLang()) void tryFile(tr('No se ha podido escribir el archivo.'), () => changeLang(lang))
  } else if (cmd === 'symbols') useUi.getState().toggle('gallery')
  else if (cmd === 'fit') fitView()
  else if (cmd === 'zoomIn') zoomCenter(1)
  else if (cmd === 'zoomOut') zoomCenter(-1)
  // Pegar pasa siempre por el portapapeles del sistema: puede traer una imagen (ver keys.ts).
  else if (cmd === 'paste' || (TEXT.includes(cmd) && isTextField(document.activeElement)))
    window.api!.editText(cmd as TextCommand)
  else document.body.dispatchEvent(new KeyboardEvent('keydown', { ...KEYS[cmd as keyof typeof KEYS], bubbles: true }))
}

/** Conecta el menú y mantiene al día el título de la ventana y el aviso de cambios. Llamar una sola vez (en App). */
export function useCommands(): void {
  const name = useFile((s) => s.name) ?? UNTITLED
  const saved = useFile((s) => s.saved)
  const dirty = useDoc((s) => isDirty(s.doc, saved))
  useEffect(() => window.api?.onCommand(run), [])
  // Abierta con doble clic en un dibujo.
  useEffect(() => {
    if (window.api) void tryFile(tr('No se ha podido abrir el archivo.'), start)
  }, [])
  useEffect(() => {
    document.title = `${name}${dirty ? '*' : ''} — TikZ Editor`
    window.api?.setDirty(dirty)
  }, [name, dirty])
}
