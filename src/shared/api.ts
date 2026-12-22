// Contrato entre la ventana (renderer) y el proceso principal. Solo tipos: lo importan los dos lados.
import type { Lang } from './i18n'

/** Órdenes que el menú manda a la ventana. */
/** Abren una ventana interior: importar código, preferencias, atajos. */
export type DialogCommand = 'import' | 'settings' | 'help'
export type FileCommand =
  | 'new'
  | 'open'
  | 'openRequested'
  | 'save'
  | 'saveAs'
  | 'exportTex'
  | 'exportSvg'
  | 'exportPng'
  | 'insertImage'
  | 'close'
export type ViewCommand = 'zoomIn' | 'zoomOut' | 'fit' | 'symbols'
/** Las que también tienen sentido dentro de un campo de texto. */
export type TextCommand = 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'delete' | 'selectAll'
export type EditCommand = TextCommand | 'duplicate' | 'rotate' | 'group' | 'ungroup'
/** Cambiar de idioma. */
export type LangCommand = 'lang:es' | 'lang:en'
export type Command = FileCommand | DialogCommand | ViewCommand | EditCommand | LangCommand

export type ExportKind = 'tex' | 'svg' | 'png'

/** Archivo de imagen que acompaña a un .tex. */
export interface Asset {
  /** Nombre relativo a la carpeta del .tex. */
  name: string
  /** `data:image/…;base64,…`. Un SVG cuyo nombre acaba en .pdf se convierte al guardarlo. */
  data: string
}

export interface OpenedImage {
  name: string
  bytes: Uint8Array
}

/** `skipped`: imágenes que no se han escrito. */
export interface Exported {
  name: string
  skipped: string[]
}

/** Qué hacer con los cambios sin guardar. */
export type UnsavedAnswer = 'save' | 'discard' | 'cancel'

/** Dibujo abierto, que se conserva mientras la ventana se recarga en otro idioma. */
export interface Stash {
  text: string
  name: string | null
  dirty: boolean
}

/** API que el preload expone como `window.api`. Las que abren un diálogo devuelven null si se cancela. */
export interface Api {
  /** Elige y lee un dibujo. No pasa a ser el archivo actual hasta `opened()`. */
  open: () => Promise<{ name: string; text: string } | null>
  /** Dibujo con el que se ha abierto la aplicación (doble clic en el archivo), o null. Una sola vez. */
  openRequested: () => Promise<{ name: string; text: string } | null>
  /** El último dibujo leído es válido: a partir de ahora Guardar escribe en él. */
  opened: () => Promise<void>
  /** Dibujo nuevo: Guardar volverá a preguntar dónde. */
  reset: () => Promise<void>
  /** Guarda en el archivo actual; sin archivo actual, o con `as`, pregunta dónde. */
  save: (text: string, as: boolean) => Promise<{ name: string } | null>
  /** Con `assets`, deja también las imágenes junto al archivo; antes de sustituir otras, pregunta. */
  exportFile: (kind: ExportKind, content: string | Uint8Array, assets?: Asset[]) => Promise<Exported | null>
  /** Elige y lee imágenes. */
  openImages: (multiple: boolean) => Promise<OpenedImage[] | null>
  /** Guarda una imagen del dibujo donde se elija. */
  saveImage: (image: Asset) => Promise<{ name: string } | null>
  askUnsaved: (name: string) => Promise<UnsavedAnswer>
  showError: (message: string, detail?: string) => Promise<void>
  /** Avisa de si hay cambios sin guardar (para preguntar al cerrar). */
  setDirty: (dirty: boolean) => void
  /** Cierra la ventana sin preguntar. */
  closeNow: () => void
  /** Cambia el idioma y recarga la ventana; `takeStash` devuelve después el dibujo, una sola vez. */
  setLang: (lang: Lang, stash: Stash) => Promise<void>
  takeStash: () => Promise<Stash | null>
  /** Edición nativa en el campo de texto con el foco. */
  editText: (cmd: TextCommand) => void
  onCommand: (fn: (cmd: Command) => void) => () => void
}
