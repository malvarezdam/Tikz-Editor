import type { ArrowTip, ConnectorElement, CurveElement, LineElement, Point } from '@/model/types'
import { connectorGeomOf } from '@/model/geom'
import { labelPoint } from '@/model/pathgeom'
import { useDoc } from '@/store/doc'
import { tipPath, tipSizePt, unitDir } from '../arrows'
import { ptToPx, toScreen, type Viewport } from '../viewport'
import TextView from './TextView'

/** Separación en px (al 100 %) entre el trazo y su etiqueta (la etiqueta va encima, como `node[above]`). */
const LABEL_GAP = 3

/** Atributos de trazo y relleno que ElementView ya calculó para el estilo. */
export interface Paint {
  stroke: string
  strokeWidth: number
  fill: string
  opacity: number
  strokeDasharray: string | undefined
}

interface Props {
  el: LineElement | CurveElement | ConnectorElement
  viewport: Viewport
  paint: Paint
}

/** Geometría en cm: puntos de control (polilínea o Bézier), cierre y punto de la etiqueta. */
interface Shape {
  kind: 'poly' | 'bezier'
  pts: Point[]
  closed: boolean
  label: Point
}

/** Punta `kind` en `tip`, llegando desde `from` (pantalla). La usa también MiscView (arcos). */
export function Tip({
  kind,
  tip,
  from,
  lw,
  zoom,
  color
}: {
  kind: ArrowTip
  tip: Point
  from: Point
  lw: number
  zoom: number
  color: string
}) {
  const s = tipSizePt(kind, lw)
  const path = tipPath(kind, tip, unitDir(from, tip), { length: ptToPx(s.length, zoom), width: ptToPx(s.width, zoom) })
  if (!path) return null
  return (
    <path
      d={path.d}
      fill={path.filled ? color : 'none'}
      stroke={color}
      strokeWidth={Math.max(ptToPx(lw, zoom), 0.5)}
      strokeLinejoin="round"
    />
  )
}

/** Línea, curva o conector, con puntas de flecha y etiqueta. */
export default function PathView({ el, viewport, paint }: Props) {
  // Solo los conectores necesitan el resto del documento; para los demás el selector devuelve null y no re-renderiza.
  const elements = useDoc((s) => (el.type === 'connector' ? s.doc.elements : null))

  let shape: Shape
  if (el.type === 'line') {
    shape = { kind: 'poly', pts: el.points, closed: el.closed, label: labelPoint(el) }
  } else if (el.type === 'curve') {
    shape = { kind: 'bezier', pts: [el.from, el.c1, el.c2, el.to], closed: false, label: labelPoint(el) }
  } else {
    const g = connectorGeomOf(el, elements ?? [])
    if (!g) return null
    shape = { kind: g.kind, pts: g.pts, closed: false, label: g.label }
  }

  const s = shape.pts.map((p) => toScreen(p, viewport))
  const d =
    shape.kind === 'poly'
      ? `M${s.map((p) => `${p.x} ${p.y}`).join(' L')}${shape.closed ? ' Z' : ''}`
      : `M${s[0].x} ${s[0].y} C${s[1].x} ${s[1].y} ${s[2].x} ${s[2].y} ${s[3].x} ${s[3].y}`
  const last = s.length - 1
  const showTips = !shape.closed && el.style.stroke !== null
  const color = el.style.stroke ?? 'none'
  const lab = toScreen(shape.label, viewport)

  return (
    <g data-id={el.id}>
      <path d={d} {...paint} strokeLinejoin="round" />
      {showTips && (
        <g opacity={paint.opacity}>
          <Tip
            kind={el.style.arrowStart}
            tip={s[0]}
            from={s[1]}
            lw={el.style.lineWidth}
            zoom={viewport.zoom}
            color={color}
          />
          <Tip
            kind={el.style.arrowEnd}
            tip={s[last]}
            from={s[last - 1]}
            lw={el.style.lineWidth}
            zoom={viewport.zoom}
            color={color}
          />
        </g>
      )}
      {el.text !== '' && (
        <TextView
          x={lab.x}
          y={lab.y - LABEL_GAP * viewport.zoom}
          text={el.text}
          fontSize={el.fontSize}
          anchor="south"
          color={el.style.textColor}
          opacity={el.style.opacity}
          zoom={viewport.zoom}
        />
      )}
    </g>
  )
}
