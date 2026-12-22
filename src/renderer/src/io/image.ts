// Lee las imágenes que se insertan, se pegan o se sueltan, y las añade al dibujo.
import type { Id, Point } from '@/model/types'
import { makeImage } from '@/model/defaults'
import { imageKind, imageMeta, naturalSize } from '@/model/imagemeta'
import { cleanFile, dataMime, newFile, setImage, toDataUrl, type ImageData } from '@/model/images'
import { toModel } from '@/canvas/viewport'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { useUi } from '@/store/ui'
import { tr } from '../../../shared/i18n'

/** Tamaño máximo del archivo, en bytes, y ancho y alto máximos (cm) al insertarla. */
const MAX_BYTES = 40 * 1024 * 1024
const MAX_CM = 8
const MIN_CM = 0.5
const PX: Record<string, number> = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 }

export interface ImageSource {
  name: string
  bytes: Uint8Array
}

/** Deja escritos en el SVG su tamaño y su `viewBox`, para que se vea igual aquí, en el PDF y en el SVG exportado. */
function readSvg(bytes: Uint8Array): ImageData {
  const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)
  const text = new TextDecoder(utf16 ? (bytes[0] === 0xff ? 'utf-16le' : 'utf-16be') : 'utf-8').decode(bytes)
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  const root = doc.documentElement
  if (doc.querySelector('parsererror') || root.localName !== 'svg') throw new Error(tr('El SVG está dañado.'))
  const box = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const hasBox = box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0
  const size = (k: string): number => {
    const m = /^\s*(\d*\.?\d+(?:e[+-]?\d+)?)\s*(px|pt|pc|mm|cm|in)?\s*$/i.exec(root.getAttribute(k) ?? '')
    return m ? Number(m[1]) * PX[(m[2] ?? '').toLowerCase()] : 0
  }
  let [w, h] = [size('width'), size('height')]
  if (w <= 0 || h <= 0) {
    const [bw, bh] = hasBox ? [box[2], box[3]] : [300, 150]
    if (w > 0) h = (w * bh) / bw
    else if (h > 0) w = (h * bw) / bh
    else [w, h] = [bw, bh]
  }
  if (!hasBox) root.setAttribute('viewBox', `0 0 ${w} ${h}`)
  root.setAttribute('width', String(Number(w.toFixed(3))))
  root.setAttribute('height', String(Number(h.toFixed(3))))
  const out = new TextEncoder().encode(new XMLSerializer().serializeToString(root))
  return { data: toDataUrl('image/svg+xml', out), ratio: w / h }
}

/** Vuelve a guardar la imagen tal como se ve: con su orientación aplicada y en un formato que LaTeX lea. */
async function redraw(bmp: ImageBitmap, mime: string): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = bmp.width
  canvas.height = bmp.height
  canvas.getContext('2d')!.drawImage(bmp, 0, 0)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime, 0.95))
  if (!blob) throw new Error(tr('La imagen es demasiado grande.'))
  return toDataUrl(mime, new Uint8Array(await blob.arrayBuffer()))
}

/** Lee una imagen. Lanza un error en español si no se puede. */
export async function readImage(src: ImageSource): Promise<ImageData> {
  const fail = (why: string): Error => new Error(`«${src.name}»: ${why}`)
  if (src.bytes.length > MAX_BYTES) throw fail(tr('ocupa más de 40 MB.'))
  const kind = imageKind(src.bytes)
  if (kind === 'pdf') throw fail(tr('los PDF no se pueden insertar. Conviértelo antes a SVG o PNG.'))
  if (kind === null) throw fail(tr('no es una imagen PNG, JPG, SVG, GIF, WebP o BMP.'))
  try {
    if (kind === 'svg') return readSvg(src.bytes)
    const bmp = await createImageBitmap(new Blob([src.bytes.slice()], { type: `image/${kind}` }))
    try {
      const ratio = bmp.width / bmp.height
      const meta = imageMeta(src.bytes)
      if ((kind === 'png' || kind === 'jpeg') && meta && meta.turn === 1)
        return { data: toDataUrl(`image/${kind}`, src.bytes), ratio }
      return { data: await redraw(bmp, kind === 'jpeg' ? 'image/jpeg' : 'image/png'), ratio }
    } finally {
      bmp.close()
    }
  } catch (e) {
    throw fail(e instanceof Error && /^(El|La|The) /.test(e.message) ? e.message : tr('el archivo está dañado.'))
  }
}

/** Centro de lo que se ve en el lienzo, en cm. */
function viewCenter(): Point {
  const r = document.querySelector('svg.canvas')?.getBoundingClientRect()
  return toModel({ x: (r?.width ?? 0) / 2, y: (r?.height ?? 0) / 2 }, useUi.getState().viewport)
}

/** Lee varias imágenes; de las que fallan, avisa juntas. */
export async function readAll(sources: ImageSource[]): Promise<{ src: ImageSource; img: ImageData }[]> {
  const ok: { src: ImageSource; img: ImageData }[] = []
  const errors: string[] = []
  for (const src of sources) {
    try {
      ok.push({ src, img: await readImage(src) })
    } catch (e) {
      errors.push((e as Error).message)
    }
  }
  if (errors.length > 0) await window.api?.showError(tr('No se ha podido leer alguna imagen.'), errors.join('\n'))
  return ok
}

/** Añade imágenes al dibujo como un solo paso de deshacer y las deja seleccionadas. */
export async function insertImages(sources: ImageSource[], at?: Point): Promise<void> {
  const ready = await readAll(sources)
  if (ready.length === 0) return
  const c = at ?? viewCenter()
  const ids: Id[] = []
  record(() => {
    ready.forEach(({ src, img }, i) => {
      const file = newFile(cleanFile(src.name, dataMime(img.data)!), img.data, useDoc.getState().doc.elements)
      const natural = naturalSize(img.data)?.w ?? MAX_CM
      const w = Math.min(Math.max(natural, MIN_CM), MAX_CM, MAX_CM * img.ratio)
      const p = { x: Number((c.x + i * 0.5).toFixed(2)), y: Number((c.y - i * 0.5).toFixed(2)) }
      const el = makeImage(p, Math.max(Number(w.toFixed(2)), 0.05), img.ratio, file, img.data)
      useDoc.getState().addElement(el)
      ids.push(el.id)
    })
  })
  useUi.getState().setTool('select')
  useUi.getState().select(ids)
}

/** Lo que se pega o se suelta: los archivos que parecen imágenes. */
export async function imageFilesOf(data: DataTransfer | null): Promise<ImageSource[]> {
  const files = [...(data?.files ?? [])]
  return Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))
}

/** Elige imágenes con el diálogo de abrir y las inserta. */
export async function chooseImages(): Promise<void> {
  const files = await window.api?.openImages(true)
  if (files) await insertImages(files)
}

/** Elige otra imagen para `id`. Si faltaba, la pone también en las demás que faltan con el mismo nombre. */
export async function replaceImage(id: Id): Promise<void> {
  const files = await window.api?.openImages(false)
  if (!files) return
  const [r] = await readAll(files)
  if (!r) return
  const { elements } = useDoc.getState().doc
  const el = elements.find((e) => e.id === id)
  if (el?.type !== 'image') return
  const targets =
    el.data === '' ? elements.filter((e) => e.type === 'image' && e.data === '' && e.file === el.file) : [el]
  const file = el.data === '' ? el.file : newFile(cleanFile(r.src.name, dataMime(r.img.data)!), r.img.data, elements)
  record(() => {
    for (const t of targets)
      useDoc.getState().updateElement(t.id, (d) => {
        if (d.type === 'image') setImage(d, r.img, file)
      })
  })
}
