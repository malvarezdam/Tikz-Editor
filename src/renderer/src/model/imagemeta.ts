// Lee las cabeceras de los archivos de imagen: formato, tamaño, resolución y orientación.
import { dataBytes, dataMime } from './images'

export type ImageKind = 'png' | 'jpeg' | 'gif' | 'webp' | 'bmp' | 'svg' | 'pdf'

function ascii(b: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...b.subarray(from, to))
}

/** Formato según el contenido (la extensión puede engañar). null si no se reconoce. */
export function imageKind(b: Uint8Array): ImageKind | null {
  if (ascii(b, 1, 4) === 'PNG') return 'png'
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg'
  if (ascii(b, 0, 4) === 'GIF8') return 'gif'
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'webp'
  if (ascii(b, 0, 2) === 'BM') return 'bmp'
  if (ascii(b, 0, 5) === '%PDF-') return 'pdf'
  return /<svg[\s>]|<svg:svg|<!DOCTYPE svg/i.test(new TextDecoder().decode(b.subarray(0, 8192))) ? 'svg' : null
}

export interface Meta {
  /** Tamaño en píxeles. */
  w: number
  h: number
  /** Puntos por pulgada; 0 si no lo dice. */
  dpi: number
  /** Orientación EXIF: 1 = tal cual; 2 a 8 = hay que girarla o reflejarla. */
  turn: number
}

function pngMeta(b: Uint8Array): Meta | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (b.length < 33) return null
  const out = { w: v.getUint32(16), h: v.getUint32(20), dpi: 0, turn: 1 }
  for (let i = 8; i + 12 <= b.length;) {
    const type = ascii(b, i + 4, i + 8)
    if (type === 'IDAT') break
    if (type === 'pHYs' && b[i + 16] === 1) out.dpi = Math.round(v.getUint32(i + 8) * 0.0254)
    i += 12 + v.getUint32(i)
  }
  return out
}

/** Orientación del bloque EXIF que empieza en `at` (tras "Exif\0\0"). */
function exifTurn(v: DataView, at: number, end: number): number {
  if (at + 8 > end) return 1
  const le = v.getUint16(at) === 0x4949
  const dir = at + v.getUint32(at + 4, le)
  if (dir + 2 > end) return 1
  const n = v.getUint16(dir, le)
  for (let k = 0; k < n; k++) {
    const e = dir + 2 + 12 * k
    if (e + 12 > end) return 1
    if (v.getUint16(e, le) === 0x0112) {
      const t = v.getUint16(e + 8, le)
      return t >= 1 && t <= 8 ? t : 1
    }
  }
  return 1
}

function jpegMeta(b: Uint8Array): Meta | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let dpi = 0
  let turn = 1
  for (let i = 2; i + 4 <= b.length;) {
    if (b[i] !== 0xff) return null
    const m = b[i + 1]
    if (m === 0xff) {
      i++
      continue
    }
    const len = v.getUint16(i + 2)
    const end = Math.min(i + 2 + len, b.length)
    // SOF0 a SOF15, menos DHT, JPG y DAC.
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return i + 9 <= b.length ? { w: v.getUint16(i + 7), h: v.getUint16(i + 5), dpi, turn } : null
    if (m === 0xe0 && ascii(b, i + 4, i + 8) === 'JFIF' && end >= i + 16) {
      const d = v.getUint16(i + 12)
      dpi = b[i + 11] === 1 ? d : b[i + 11] === 2 ? Math.round(d * 2.54) : 0
    }
    if (m === 0xe1 && ascii(b, i + 4, i + 8) === 'Exif') turn = exifTurn(v, i + 10, end)
    i = i + 2 + len
  }
  return null
}

/** Datos de un PNG o un JPG. null si la cabecera está dañada. */
export function imageMeta(b: Uint8Array): Meta | null {
  try {
    const m = imageKind(b) === 'png' ? pngMeta(b) : imageKind(b) === 'jpeg' ? jpegMeta(b) : null
    return m && m.w > 0 && m.h > 0 ? m : null
  } catch {
    return null
  }
}

/**
 * Tamaño (cm) con el que LaTeX pone la imagen si no se le dice otro: pdfTeX cuenta 72 ppp cuando el archivo no lo
 * dice. Un SVG lleva sus medidas escritas en píxeles de 96 ppp.
 */
export function naturalSize(data: string): { w: number; h: number } | null {
  const bytes = dataBytes(data)
  if (dataMime(data) === 'image/svg+xml') {
    const root = /<svg[^>]*>/.exec(new TextDecoder().decode(bytes))?.[0] ?? ''
    const px = (k: string): number => Number(new RegExp(`\\s${k}="([\\d.]+)"`).exec(root)?.[1] ?? 0)
    const [w, h] = [px('width'), px('height')]
    return w > 0 && h > 0 ? { w: (w / 96) * 2.54, h: (h / 96) * 2.54 } : null
  }
  const m = imageMeta(bytes)
  const cm = 2.54 / (m?.dpi || 72)
  return m && { w: m.w * cm, h: m.h * cm }
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

/** Anota en un PNG su resolución, para que otros programas lo pongan a su tamaño real. */
export function withDpi(png: Uint8Array, dpi: number): Uint8Array {
  const chunk = new Uint8Array(21)
  const v = new DataView(chunk.buffer)
  const perMeter = Math.round(dpi / 0.0254)
  v.setUint32(0, 9)
  chunk.set([0x70, 0x48, 0x59, 0x73], 4)
  v.setUint32(8, perMeter)
  v.setUint32(12, perMeter)
  chunk[16] = 1
  let c = 0xffffffff
  for (const x of chunk.subarray(4, 17)) c = CRC[(c ^ x) & 255] ^ (c >>> 8)
  v.setUint32(17, (c ^ 0xffffffff) >>> 0)
  // Justo después de la cabecera (firma de 8 bytes + IHDR de 25).
  const out = new Uint8Array(png.length + 21)
  out.set(png.subarray(0, 33))
  out.set(chunk, 33)
  out.set(png.subarray(33), 54)
  return out
}
