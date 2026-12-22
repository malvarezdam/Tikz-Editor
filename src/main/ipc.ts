// Archivos y diálogos. La ventana nunca maneja rutas: solo recibe y manda contenidos, y los sitios los elige el usuario.
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { dialog, ipcMain, type BrowserWindow, type FileFilter } from 'electron'
import { assetBytes } from './images'
import type { Asset, ExportKind, Exported, Stash, TextCommand, UnsavedAnswer } from '../shared/api'
import { tr, type Lang } from '../shared/i18n'

const DOC_EXT = '.tikzdoc'
// Funciones, porque el idioma se conoce después de cargar este módulo.
const docFilter = (): FileFilter => ({ name: tr('Dibujo de TikZ Editor'), extensions: ['tikzdoc'] })
const exportFilter = (kind: ExportKind): FileFilter => ({
  name: { tex: tr('Documento LaTeX'), svg: tr('Imagen SVG'), png: tr('Imagen PNG') }[kind],
  extensions: [kind]
})
const imageFilter = (): FileFilter => ({
  name: tr('Imágenes'),
  extensions: ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'bmp']
})
/** Tamaño máximo de una imagen, en bytes. */
const MAX_IMAGE = 40 * 1024 * 1024

/**
 * Escribe primero en un archivo temporal de la misma carpeta y luego lo cambia por el definitivo: si algo falla a
 * medias, el dibujo anterior queda intacto.
 */
async function writeSafe(path: string, data: string | Uint8Array): Promise<void> {
  const tmp = join(dirname(path), `~${basename(path)}.tmp`)
  try {
    await writeFile(tmp, data, 'utf8')
    await rename(tmp, path)
  } catch {
    // Carpetas sincronizadas o sin permiso para crear archivos: se escribe directamente (si falla, avisa quien llama).
    await rm(tmp, { force: true }).catch(() => undefined)
    await writeFile(path, data, 'utf8')
  }
}

function withExt(path: string, ext: string): string {
  return extname(path) === '' ? path + ext : path
}

function docName(path: string): string {
  return basename(path, DOC_EXT)
}

/** Ruta de una imagen dentro de `dir`, o null si su nombre se sale de esa carpeta. */
function assetPath(dir: string, name: string): string | null {
  if (name === '' || isAbsolute(name) || /^[A-Za-z]:|[<>:"|?*\x00-\x1f]/.test(name)) return null
  const path = resolve(dir, name)
  const rel = relative(dir, path)
  const ok = rel !== '' && !rel.startsWith('..') && !isAbsolute(rel) && /\.(png|jpe?g|pdf)$/i.test(path)
  return ok ? path : null
}

/** Contenido de un archivo, o null si no existe. */
async function existing(path: string): Promise<Buffer | null> {
  return readFile(path).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return null
    throw e
  })
}

export interface WindowState {
  dirty: boolean
  /** Cerrar ya sin preguntar. */
  force: boolean
  /** Dibujo que Windows ha pedido abrir y la ventana aún no ha leído. */
  request: string | null
}

export function registerIpc(win: BrowserWindow, state: WindowState, changeLang: (lang: Lang) => Promise<void>): void {
  /** Archivo donde guarda "Guardar". */
  let current: string | null = null
  /** Leído con "Abrir", a falta de que la ventana lo dé por bueno. */
  let pending: string | null = null
  /** Última exportación de cada tipo, para volver a proponerla. */
  const lastExport: Partial<Record<ExportKind, string>> = {}

  /** Imágenes escritas por esta ventana: volver a exportar las sustituye sin preguntar. */
  const written = new Set<string>()

  /**
   * Deja las imágenes en la carpeta del .tex. Si alguna sustituiría a un archivo distinto, pregunta. Devuelve las que no
   * se han escrito, o null si se cancela.
   */
  async function writeAssets(dir: string, assets: Asset[]): Promise<string[] | null> {
    const skipped: string[] = []
    const todo: { name: string; path: string; bytes: Buffer }[] = []
    const clash: typeof todo = []
    for (const a of assets) {
      const path = assetPath(dir, String(a.name))
      if (!path) {
        skipped.push(String(a.name))
        continue
      }
      const item = { name: a.name, path, bytes: await assetBytes(a) }
      const old = await existing(path)
      if (old?.equals(item.bytes)) continue
      if (old && !written.has(path.toLowerCase())) clash.push(item)
      else todo.push(item)
    }
    if (clash.length > 0) {
      const r = await dialog.showMessageBox(win, {
        type: 'warning',
        title: 'TikZ Editor',
        message: tr('En la carpeta ya hay otras imágenes con el mismo nombre.'),
        detail: clash.map((c) => c.name).join('\n'),
        buttons: [tr('Sustituir'), tr('Conservar las que hay'), tr('Cancelar')],
        defaultId: 1,
        cancelId: 2,
        noLink: true
      })
      if (r.response === 2) return null
      if (r.response === 0) todo.push(...clash)
      else skipped.push(...clash.map((c) => c.name))
    }
    for (const t of todo) {
      await mkdir(dirname(t.path), { recursive: true })
      await writeSafe(t.path, t.bytes)
      written.add(t.path.toLowerCase())
    }
    return skipped
  }

  ipcMain.handle('file:open', async () => {
    const r = await dialog.showOpenDialog(win, { filters: [docFilter()], properties: ['openFile'] })
    if (r.canceled || !r.filePaths[0]) return null
    const text = await readFile(r.filePaths[0], 'utf8')
    pending = r.filePaths[0]
    return { name: docName(pending), text }
  })

  ipcMain.handle('file:requested', async () => {
    const path = state.request
    state.request = null
    if (!path) return null
    const text = await readFile(path, 'utf8')
    pending = path
    return { name: docName(path), text }
  })

  ipcMain.handle('file:opened', () => {
    if (pending) current = pending
    pending = null
    delete lastExport.tex
    delete lastExport.svg
    delete lastExport.png
  })

  ipcMain.handle('file:reset', () => {
    current = null
    pending = null
    delete lastExport.tex
    delete lastExport.svg
    delete lastExport.png
  })

  ipcMain.handle('file:save', async (_e, text: string, as: boolean) => {
    let path = current
    if (!path || as) {
      const r = await dialog.showSaveDialog(win, { filters: [docFilter()], defaultPath: path ?? `dibujo${DOC_EXT}` })
      if (r.canceled || !r.filePath) return null
      path = withExt(r.filePath, DOC_EXT)
    }
    await writeSafe(path, String(text))
    current = path
    return { name: docName(path) }
  })

  ipcMain.handle(
    'file:export',
    async (_e, kind: ExportKind, content: string | Uint8Array, assets: Asset[]): Promise<Exported | null> => {
      const filter = exportFilter(kind)
      if (!filter) return null
      const base = current ? join(dirname(current), docName(current)) : tr('dibujo')
      const r = await dialog.showSaveDialog(win, {
        filters: [filter],
        defaultPath: lastExport[kind] ?? `${base}.${kind}`
      })
      if (r.canceled || !r.filePath) return null
      const path = withExt(r.filePath, `.${kind}`)
      const skipped = await writeAssets(dirname(path), assets)
      if (!skipped) return null
      await writeSafe(path, content)
      lastExport[kind] = path
      return { name: basename(path), skipped }
    }
  )

  ipcMain.handle('image:open', async (_e, multiple: boolean) => {
    const r = await dialog.showOpenDialog(win, {
      filters: [imageFilter()],
      properties: multiple ? ['openFile', 'multiSelections'] : ['openFile']
    })
    if (r.canceled || r.filePaths.length === 0) return null
    return Promise.all(
      r.filePaths.map(async (path) => {
        if ((await stat(path)).size > MAX_IMAGE) throw new Error(tr('«{0}» ocupa más de 40 MB.', basename(path)))
        return { name: basename(path), bytes: new Uint8Array(await readFile(path)) }
      })
    )
  })

  ipcMain.handle('image:save', async (_e, image: Asset) => {
    const ext = extname(image.name).slice(1).toLowerCase()
    const base = basename(image.name)
    const r = await dialog.showSaveDialog(win, {
      filters: [{ name: ext === 'pdf' ? tr('Documento PDF') : tr('Imagen'), extensions: [ext] }],
      defaultPath: current ? join(dirname(current), base) : base
    })
    if (r.canceled || !r.filePath) return null
    const path = withExt(r.filePath, `.${ext}`)
    await writeSafe(path, await assetBytes(image))
    return { name: basename(path) }
  })

  ipcMain.handle('dialog:unsaved', async (_e, name: string): Promise<UnsavedAnswer> => {
    const r = await dialog.showMessageBox(win, {
      type: 'warning',
      title: 'TikZ Editor',
      message: tr('¿Guardar los cambios de «{0}»?', name),
      detail: tr('Si no los guardas, se perderán.'),
      buttons: [tr('Guardar'), tr('No guardar'), tr('Cancelar')],
      defaultId: 0,
      cancelId: 2,
      noLink: true
    })
    return (['save', 'discard', 'cancel'] as const)[r.response] ?? 'cancel'
  })

  ipcMain.handle('dialog:error', async (_e, message: string, detail?: string) => {
    await dialog.showMessageBox(win, {
      type: 'error',
      title: 'TikZ Editor',
      message: String(message),
      detail: detail ? String(detail) : undefined,
      buttons: [tr('Aceptar')],
      noLink: true
    })
  })

  let stash: Stash | null = null
  ipcMain.handle('lang:set', async (_e, lang: Lang, open: Stash) => {
    stash = open
    await changeLang(lang === 'en' ? 'en' : 'es')
  })
  ipcMain.handle('lang:stash', () => {
    const s = stash
    stash = null
    return s
  })

  ipcMain.on('win:dirty', (_e, dirty: boolean) => {
    state.dirty = dirty === true
  })
  ipcMain.on('win:close', () => {
    state.force = true
    win.close()
  })
  ipcMain.on('win:edit', (_e, cmd: TextCommand) => {
    const edit: Record<TextCommand, () => void> = {
      undo: () => win.webContents.undo(),
      redo: () => win.webContents.redo(),
      cut: () => win.webContents.cut(),
      copy: () => win.webContents.copy(),
      paste: () => win.webContents.paste(),
      delete: () => win.webContents.delete(),
      selectAll: () => win.webContents.selectAll()
    }
    edit[cmd]?.()
  })
}

/** Quita los manejadores al cerrar la ventana, para poder crear otra. */
export function unregisterIpc(): void {
  for (const c of [
    'file:open',
    'file:requested',
    'file:opened',
    'file:reset',
    'file:save',
    'file:export',
    'image:open',
    'image:save',
    'dialog:unsaved',
    'dialog:error',
    'lang:set',
    'lang:stash'
  ])
    ipcMain.removeHandler(c)
  for (const c of ['win:dirty', 'win:close', 'win:edit']) ipcMain.removeAllListeners(c)
}
