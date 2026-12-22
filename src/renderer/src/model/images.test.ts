import { describe, expect, it } from 'vitest'
import * as d from './defaults'
import { imageKind, imageMeta, naturalSize, withDpi } from './imagemeta'
import {
  cleanFile,
  dataBytes,
  fileKey,
  fitExt,
  imageAssets,
  imageFiles,
  isFileName,
  isImageData,
  newFile,
  setImage,
  toDataUrl
} from './images'
import { setGeom } from './props'
import { handlesOf, resizeKeep } from '@/canvas/tools/resize'

const O = { x: 0, y: 0 }
/** PNG de 1×1 completo. */
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const svg = (attrs: string): string =>
  toDataUrl('image/svg+xml', new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" ${attrs}/>`))
const image = (file: string, data: string) => d.makeImage(O, 4, 2, file, data)

describe('nombres de archivo', () => {
  it('quita lo que LaTeX no admite', () => {
    expect(cleanFile('Señal de vídeo (1).PNG', 'image/png')).toBe('Senal-de-video-1.png')
    expect(cleanFile('foto.webp', 'image/png')).toBe('foto.png')
    expect(cleanFile('C:\\x\\ñ%.jpeg', 'image/jpeg')).toBe('n.jpg')
    expect(cleanFile('.png', 'image/png')).toBe('imagen.png')
    expect(cleanFile('aux.svg', 'image/svg+xml')).toBe('img-aux.svg')
  })

  it('valida, compara y ajusta la extensión', () => {
    expect(['a.png', 'figs/a_b', 'a b.jpg'].every(isFileName)).toBe(true)
    expect(['', ' ', 'a%', 'a}b', 'a\\b', '$x$'].some(isFileName)).toBe(false)
    expect(fileKey('figs/Foto.PNG')).toBe('foto')
    expect(fileKey('v1.2')).toBe('v1.2')
    expect(fitExt('figs/a.png', 'image/jpeg')).toBe('figs/a.jpg')
    expect(fitExt('a', 'image/jpeg')).toBe('a')
    expect(fitExt('a.pdf', 'image/svg+xml')).toBe('a.pdf')
  })

  it('imágenes distintas no comparten archivo; la misma sí', () => {
    const s = svg('width="10" height="5"')
    const els = [image('a.png', PNG), image('a.png', PNG), image('A.svg', s), image('a.png', '')]
    expect([...imageFiles(els).values()]).toEqual(['a.png', 'a.png', 'A-2.pdf', 'a.png'])
    expect(imageAssets(els)).toEqual({
      files: [
        { name: 'a.png', data: PNG },
        { name: 'A-2.pdf', data: s }
      ],
      missing: 1
    })
    expect(newFile('a.png', s, els)).toBe('A.svg')
    expect(newFile('a.png', svg('width="1"'), els)).toBe('a-2.png')
    expect(imageAssets([image('figs/a', PNG)]).files[0].name).toBe('figs/a.png')
  })
})

describe('datos', () => {
  it('ida y vuelta de bytes, también en trozos', () => {
    const b = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 7) & 255)
    expect(dataBytes(toDataUrl('image/png', b))).toEqual(b)
    expect(isImageData(toDataUrl('image/png', b))).toBe(true)
    expect(isImageData(PNG)).toBe(true)
    for (const bad of [
      '',
      'data:image/png;base64,',
      'data:text/html;base64,AAAA',
      `${PNG}<x`,
      'data:image/png;base64,A*AA'
    ])
      expect(isImageData(bad)).toBe(false)
  })

  it('cabeceras: formato, tamaño y resolución', () => {
    const png = dataBytes(PNG)
    expect(imageKind(png)).toBe('png')
    expect(imageMeta(png)).toEqual({ w: 1, h: 1, dpi: 0, turn: 1 })
    expect(imageMeta(withDpi(png, 300))?.dpi).toBe(300)
    expect(naturalSize(PNG)?.w).toBeCloseTo(2.54 / 72)
    expect(naturalSize(svg('width="96" height="48"'))).toEqual({ w: 2.54, h: 1.27 })
    expect(imageKind(new TextEncoder().encode('hola'))).toBeNull()
    expect(imageMeta(png.subarray(0, 12))).toBeNull()
  })

  it('JPG: resolución, orientación EXIF y tamaño', () => {
    const jpg = Uint8Array.from([
      ...[0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 2, 0, 100, 0, 100, 0, 0],
      ...[0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 42, 0, 8, 0, 0, 0],
      ...[1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0],
      ...[0xff, 0xc0, 0, 11, 8, 0, 20, 0, 30, 1, 1, 0x11, 0]
    ])
    expect(imageMeta(jpg)).toEqual({ w: 30, h: 20, dpi: 254, turn: 6 })
    for (let i = 0; i < jpg.length; i++) expect(() => imageMeta(jpg.subarray(0, i))).not.toThrow()
  })
})

describe('proporción', () => {
  it('fija: el otro lado se adapta y solo hay tiradores en las esquinas', () => {
    const el = image('a.png', PNG)
    expect([el.w, el.h]).toEqual([4, 2])
    setGeom(el, 'h', 3)
    expect([el.w, el.h]).toEqual([6, 3])
    expect(handlesOf(el)).toHaveLength(4)
    const box = resizeKeep({ minX: 0, minY: 0, maxX: 4, maxY: 2 }, 'se', { x: 8, y: -1 })
    expect(box).toEqual({ minX: 0, minY: -2, maxX: 8, maxY: 2 })
    const tiny = resizeKeep({ minX: 0, minY: 0, maxX: 4, maxY: 2 }, 'nw', { x: 9, y: -9 })
    expect(tiny).toEqual({ minX: 3.5, minY: 0, maxX: 4, maxY: 0.25 })
  })

  it('libre: cada lado por su cuenta', () => {
    const el = { ...image('a.png', PNG), keep: false }
    setGeom(el, 'h', 3)
    expect([el.w, el.h]).toEqual([4, 3])
    expect(handlesOf(el)).toHaveLength(8)
  })

  it('al poner la imagen que faltaba se mantiene el ancho', () => {
    const el = d.makeImage(O, 4, 0, 'figs/a.png', '')
    expect(el.h).toBe(3)
    setImage(el, { data: PNG, ratio: 1 })
    expect(el).toMatchObject({ w: 4, h: 4, file: 'figs/a.png', data: PNG })
  })
})
