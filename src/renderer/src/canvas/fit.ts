import { elementBox, unionBox } from '@/model/geom'
import { useDoc } from '@/store/doc'
import { useUi } from '@/store/ui'
import { PX_PER_CM, zoomAt } from './viewport'

/** Margen en px alrededor del dibujo (deja sitio a las etiquetas de unos ejes). */
const PAD = 60
/** Al ver todo no se amplía más que esto. */
const MAX_FIT = 1.5
const STEP = 1.25

function canvasSize(): { width: number; height: number } | null {
  const r = document.querySelector('svg.canvas')?.getBoundingClientRect()
  return r && r.width > 0 && r.height > 0 ? r : null
}

/** Encuadra todo el dibujo; vacío, vuelve al origen al 100 %. */
export function fitView(): void {
  const size = canvasSize()
  if (!size) return
  const elements = useDoc.getState().doc.elements
  const box = unionBox(elements.filter((e) => !e.hidden).map((e) => elementBox(e, elements)))
  const ui = useUi.getState()
  if (!box) {
    ui.setViewport({ zoom: 1, panX: size.width / 2, panY: size.height / 2 })
    return
  }
  const scale = (px: number, cm: number): number => Math.max(px - 2 * PAD, 50) / (Math.max(cm, 0.1) * PX_PER_CM)
  const want = Math.min(scale(size.width, box.maxX - box.minX), scale(size.height, box.maxY - box.minY), MAX_FIT)
  const zoom = zoomAt({ panX: 0, panY: 0, zoom: 1 }, 0, 0, want).zoom
  const k = PX_PER_CM * zoom
  ui.setViewport({
    zoom,
    panX: size.width / 2 - ((box.minX + box.maxX) / 2) * k,
    panY: size.height / 2 + ((box.minY + box.maxY) / 2) * k
  })
}

export function zoomCenter(dir: 1 | -1): void {
  const size = canvasSize()
  if (size) useUi.getState().zoomAt(size.width / 2, size.height / 2, dir > 0 ? STEP : 1 / STEP)
}
