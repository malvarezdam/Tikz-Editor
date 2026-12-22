// Imágenes del dibujo: formato de sus datos, nombres de archivo para LaTeX y proporciones. Sin navegador.
import type { Element, Id, ImageElement } from './types'
import { round6 } from './geom'

/** Formatos que se guardan en el dibujo. Los demás se convierten al insertarlos. */
export const IMAGE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' }
const DATA_RE = /^data:(image\/(?:png|jpeg|svg\+xml));base64,/
/** Extensiones que entiende `\includegraphics`. */
const KNOWN_EXT = /\.(png|jpe?g|svg|pdf|eps|gif|webp|bmp)$/i
/** Caracteres que rompen `\includegraphics` o que Windows no admite en un archivo. */
const BAD_FILE = /[{}%#\\$"~^&<>|?*,[\]\x00-\x1f]/
/** Proporción del hueco de una imagen que falta. */
export const MISSING_RATIO = 4 / 3

/** Tipo de unos datos `data:…`, o null si no son de una imagen que se pueda guardar. */
export function dataMime(data: string): string | null {
  return DATA_RE.exec(data)?.[1] ?? null
}

/** ¿Son datos de imagen bien escritos? Por trozos: una sola expresión sobre millones de letras agota la memoria. */
export function isImageData(data: string): boolean {
  const head = DATA_RE.exec(data)?.[0].length ?? 0
  if (head === 0 || data.length === head || (data.length - head) % 4 !== 0) return false
  const body = data.slice(head).replace(/={1,2}$/, '')
  for (let i = 0; i < body.length; i += 50000) if (!/^[A-Za-z0-9+/]*$/.test(body.slice(i, i + 50000))) return false
  return true
}

/** Nombre válido para escribirlo en `\includegraphics` (puede llevar carpetas). */
export function isFileName(file: string): boolean {
  return file.trim() !== '' && file.length <= 200 && !BAD_FILE.test(file)
}

function split(file: string): { base: string; ext: string } {
  const ext = KNOWN_EXT.exec(file)?.[0] ?? ''
  return { base: file.slice(0, file.length - ext.length), ext }
}

/** Nombre sin carpetas ni extensión, en minúsculas: con él se busca una imagen que nombra el código. */
export function fileKey(file: string): string {
  return split(file.replace(/^.*[\\/]/, '')).base.toLowerCase()
}

/** Nombre de archivo sencillo (letras sin tildes, números, - y _) para un archivo elegido por el usuario. */
export function cleanFile(name: string, mime: string): string {
  const base = split(name.replace(/^.*[\\/]/, ''))
    .base.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  const safe = base === '' ? 'imagen' : /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) ? `img-${base}` : base
  return `${safe}.${IMAGE_EXT[mime]}`
}

/** `file` con la extensión que corresponde a los datos. Sin extensión se queda igual: LaTeX la busca. */
export function fitExt(file: string, mime: string): string {
  const { base, ext } = split(file)
  if (ext === '') return file
  const e = ext.slice(1).toLowerCase()
  const ok = mime === 'image/svg+xml' ? ['svg', 'pdf'] : mime === 'image/jpeg' ? ['jpg', 'jpeg'] : ['png']
  return ok.includes(e) ? file : `${base}.${IMAGE_EXT[mime]}`
}

/** `file`, o `file-2`, `file-3`… si ya lo usa una imagen distinta. `used`: clave de archivo → sus datos. */
function free(file: string, data: string, used: ReadonlyMap<string, string>): string {
  const { base, ext } = split(file)
  let out = file
  for (let k = 2; ; k++) {
    const other = used.get(split(out).base.toLowerCase())
    // Una imagen que falta se da por la misma que otra con su nombre.
    if (other === undefined || other === data || other === '' || data === '') return out
    out = `${base}-${k}${ext}`
  }
}

/** Nombre libre para una imagen nueva; la misma imagen repetida comparte el suyo. */
export function newFile(file: string, data: string, elements: Element[]): string {
  const used = new Map<string, string>()
  for (const el of elements)
    if (el.type === 'image') {
      if (el.data === data) return el.file
      const key = split(el.file).base.toLowerCase()
      used.set(key, el.data || used.get(key) || '')
    }
  return free(file, data, used)
}

/**
 * Archivo que nombra el código para cada imagen: sin choques entre imágenes distintas, y con los SVG como PDF, que es
 * lo que entiende LaTeX.
 */
export function imageFiles(elements: Element[]): Map<Id, string> {
  const used = new Map<string, string>()
  const out = new Map<Id, string>()
  for (const el of elements) {
    if (el.type !== 'image' || el.hidden) continue
    const file = free(el.file, el.data, used)
    const key = split(file).base.toLowerCase()
    used.set(key, el.data || used.get(key) || '')
    out.set(el.id, file.replace(/\.svg$/i, '.pdf'))
  }
  return out
}

/** Archivo que acompaña al .tex. */
export interface ImageFile {
  name: string
  /** `data:` de la imagen. Si es un SVG y el nombre acaba en .pdf, hay que convertirlo. */
  data: string
}

/** Archivos de imagen del dibujo, sin repetir, y cuántas imágenes no se tienen. */
export function imageAssets(elements: Element[]): { files: ImageFile[]; missing: number } {
  const names = imageFiles(elements)
  const files = new Map<string, ImageFile>()
  let missing = 0
  for (const el of elements) {
    if (el.type !== 'image' || el.hidden) continue
    const mime = dataMime(el.data)
    if (!mime) {
      missing++
      continue
    }
    const file = names.get(el.id)!
    const ext = mime === 'image/svg+xml' ? 'pdf' : IMAGE_EXT[mime]
    const name = split(file).ext === '' ? `${file}.${ext}` : file
    files.set(name.toLowerCase(), { name, data: el.data })
  }
  return { files: [...files.values()], missing }
}

/** Con la proporción fija, ajusta el alto al ancho (MUTA). */
export function fitHeight(el: ImageElement): void {
  if (el.keep && el.ratio > 0) el.h = round6(el.w / el.ratio)
}

export interface ImageData {
  /** `data:image/…;base64,…` */
  data: string
  /** Ancho entre alto. */
  ratio: number
}

/** Pone otros datos en una imagen, sin moverla (MUTA). El ancho se mantiene. */
export function setImage(el: ImageElement, img: ImageData, file = el.file): void {
  el.data = img.data
  el.ratio = img.ratio
  el.file = fitExt(file, dataMime(img.data)!)
  fitHeight(el)
}

/** Bytes de una imagen `data:…`. */
export function dataBytes(data: string): Uint8Array {
  const bin = atob(data.slice(data.indexOf(',') + 1))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function toDataUrl(mime: string, bytes: Uint8Array): string {
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += 0x8000) parts.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)))
  return `data:${mime};base64,${btoa(parts.join(''))}`
}
