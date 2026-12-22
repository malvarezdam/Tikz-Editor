// Dibujo completo como PNG: se pinta su SVG en un canvas con la resolución pedida.
import type { Doc } from '@/model/types'
import { toDataUrl } from '@/model/images'
import { withDpi } from '@/model/imagemeta'
import { svgFigure } from './svg'
import { tr } from '../../../shared/i18n'

/** Límites del canvas del navegador. */
const MAX_SIDE = 16000
const MAX_AREA = 200e6

/** PNG del documento a `dpi` puntos por pulgada. null si no hay nada visible. Lanza si sale demasiado grande. */
export async function pngDocument(doc: Doc, dpi: number, transparent: boolean): Promise<Uint8Array | null> {
  const fig = await svgFigure(doc)
  if (!fig) return null
  const w = Math.max(Math.round((fig.w / 2.54) * dpi), 1)
  const h = Math.max(Math.round((fig.h / 2.54) * dpi), 1)
  if (Math.max(w, h) > MAX_SIDE || w * h > MAX_AREA)
    throw new Error(tr('La imagen tendría {0} × {1} píxeles, que es demasiado. Elige una resolución menor.', w, h))
  const img = new Image()
  // El tamaño del SVG, en píxeles: así se dibuja directamente a la resolución final.
  const svg = fig.svg.replace(/(<svg[^>]*?) width="[^"]*" height="[^"]*"/, `$1 width="${w}" height="${h}"`)
  img.src = toDataUrl('image/svg+xml', new TextEncoder().encode(svg))
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  if (!transparent) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(img, 0, 0, w, h)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error(tr('No hay memoria para una imagen tan grande. Elige una resolución menor.'))
  return withDpi(new Uint8Array(await blob.arrayBuffer()), dpi)
}
