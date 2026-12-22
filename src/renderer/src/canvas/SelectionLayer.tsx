import { connectorGeomOf, elementBox, unionBox, type Box } from '@/model/geom'
import { useDoc } from '@/store/doc'
import { useUi } from '@/store/ui'
import { cmToPx, toScreen, type Viewport } from './viewport'

/** Margen en px entre la figura y su marco de selección. */
const PAD = 3

/** Rectángulo de pantalla (px) de una caja del modelo, con margen `pad`. */
export function screenRect(b: Box, v: Viewport, pad = 0): { x: number; y: number; width: number; height: number } {
  const tl = toScreen({ x: b.minX, y: b.maxY }, v)
  return {
    x: tl.x - pad,
    y: tl.y - pad,
    width: cmToPx(b.maxX - b.minX, v.zoom) + 2 * pad,
    height: cmToPx(b.maxY - b.minY, v.zoom) + 2 * pad
  }
}

export default function SelectionLayer() {
  const elements = useDoc((s) => s.doc.elements)
  const selection = useUi((s) => s.selection)
  const viewport = useUi((s) => s.viewport)
  // Un conector sin recorrido (un extremo oculto) no se dibuja: tampoco su marco.
  const selected = elements.filter(
    (el) =>
      selection.includes(el.id) && !el.hidden && !(el.type === 'connector' && connectorGeomOf(el, elements) === null)
  )
  if (selected.length === 0) return null
  const boxes = selected.map((el) => elementBox(el, elements))
  const union = selected.length > 1 ? unionBox(boxes) : null
  return (
    <g pointerEvents="none" fill="none" stroke="#0969da" strokeWidth={1}>
      {selected.map((el, i) => (
        <rect key={el.id} {...screenRect(boxes[i], viewport, PAD)} />
      ))}
      {union && <rect {...screenRect(union, viewport, PAD * 2)} strokeDasharray="4 3" />}
    </g>
  )
}
