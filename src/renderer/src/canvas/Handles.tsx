import type { Element, Point } from '@/model/types'
import { elementBox, isRotatable, localBox, rotationPivot } from '@/model/geom'
import { rotatePoint, vertices } from '@/model/pathgeom'
import { arcVertices } from '@/model/miscgeom'
import { useDoc } from '@/store/doc'
import { useUi } from '@/store/ui'
import { HANDLE_CURSOR, handlePoint, handlesOf, isResizable } from './tools/resize'
import { toScreen, type Viewport } from './viewport'
import { tr } from '../../../shared/i18n'

/** Lado del tirador en px. */
const SIZE = 8
/** Distancia en px del tirador de giro al borde superior de la figura. */
const ROT_GAP = 22

/** Tirador de giro (`data-rotate`): un círculo sobre el centro del borde superior, girado con la figura. */
function RotateHandle({ el, viewport }: { el: Element; viewport: Viewport }) {
  if (!isRotatable(el)) return null
  const b = localBox(el)
  const rot = el.rotate ?? 0
  const top = toScreen(rotatePoint({ x: (b.minX + b.maxX) / 2, y: b.maxY }, rotationPivot(el), rot), viewport)
  // Dirección "arriba" de la figura girada, en pantalla (y hacia abajo).
  const a = (rot * Math.PI) / 180
  const h = { x: top.x - ROT_GAP * Math.sin(a), y: top.y - ROT_GAP * Math.cos(a) }
  return (
    <g>
      <line x1={top.x} y1={top.y} x2={h.x} y2={h.y} stroke="#0969da" strokeWidth={1} pointerEvents="none" />
      <circle
        data-rotate=""
        cx={h.x}
        cy={h.y}
        r={SIZE / 2 + 1}
        fill="#ffffff"
        stroke="#0969da"
        strokeWidth={1}
        style={{ cursor: 'grab' }}
      />
    </g>
  )
}

/** Tirador de la vista de unos ejes 3D (`data-view`): se arrastra en cualquier dirección. */
function ViewHandle({ el, viewport }: { el: Element; viewport: Viewport }) {
  const b = elementBox(el)
  const p = toScreen({ x: (b.minX + b.maxX) / 2, y: b.maxY }, viewport)
  const y = p.y - ROT_GAP
  return (
    <g>
      <line x1={p.x} y1={p.y} x2={p.x} y2={y} stroke="#0969da" strokeWidth={1} pointerEvents="none" />
      <circle data-view="" cx={p.x} cy={y} r={9} fill="#0969da" style={{ cursor: 'grab' }}>
        <title>{tr('Arrastra para girar la vista')}</title>
      </circle>
      <path
        d={`M${p.x - 5} ${y} h10 M${p.x} ${y - 5} v10 M${p.x - 3} ${y - 2} l-2 2 l2 2 M${p.x + 3} ${y - 2} l2 2 l-2 2`}
        stroke="#ffffff"
        fill="none"
        pointerEvents="none"
      />
    </g>
  )
}

/** Marca del (0,0) de una función: una cruz que no se puede pulsar. */
function OriginMark({ p }: { p: Point }) {
  const d = `M${p.x - 6} ${p.y} h12 M${p.x} ${p.y - 6} v12`
  return <path d={d} stroke="#0969da" strokeWidth={1.5} pointerEvents="none" />
}

/**
 * Tiradores del único elemento seleccionado (si no está bloqueado):
 * rect/elipse/rejilla/función → 8 de tamaño (`data-handle`; en una función cambian su escala); línea/curva → uno por vértice (`data-vertex` = índice);
 * ejes 3D → además, el que gira la vista (`data-view`); arco → sus dos extremos (`data-vertex` 0 y 1). Rect, elipse, imagen y texto llevan además el tirador de giro; si están
 * girados no se pueden redimensionar con el ratón (el tamaño se cambia en el panel).
 */
export default function Handles() {
  const elements = useDoc((s) => s.doc.elements)
  const selection = useUi((s) => s.selection)
  const viewport = useUi((s) => s.viewport)
  if (selection.length !== 1) return null
  const el = elements.find((x) => x.id === selection[0])
  if (!el || el.hidden || el.locked) return null
  if (el.type === 'line' || el.type === 'curve' || el.type === 'arc') {
    const vs = (el.type === 'arc' ? arcVertices(el) : vertices(el)).map((p) => toScreen(p, viewport))
    return (
      <g>
        {el.type === 'curve' && (
          // Guías de los puntos de control: from→c1 y to→c2.
          <g pointerEvents="none" stroke="#0969da" strokeWidth={1} strokeDasharray="3 3">
            <line x1={vs[0].x} y1={vs[0].y} x2={vs[1].x} y2={vs[1].y} />
            <line x1={vs[3].x} y1={vs[3].y} x2={vs[2].x} y2={vs[2].y} />
          </g>
        )}
        {vs.map((s, i) =>
          el.type === 'curve' && (i === 1 || i === 2) ? (
            <circle
              key={i}
              data-vertex={i}
              cx={s.x}
              cy={s.y}
              r={SIZE / 2}
              fill="#0969da"
              stroke="#ffffff"
              strokeWidth={1}
              style={{ cursor: 'move' }}
            />
          ) : (
            <rect
              key={i}
              data-vertex={i}
              x={s.x - SIZE / 2}
              y={s.y - SIZE / 2}
              width={SIZE}
              height={SIZE}
              fill="#ffffff"
              stroke="#0969da"
              strokeWidth={1}
              style={{ cursor: 'move' }}
            />
          )
        )}
      </g>
    )
  }
  const resize = isResizable(el) && !(isRotatable(el) && el.rotate)
  if (!resize && !isRotatable(el)) return null
  const box = elementBox(el)
  return (
    <g>
      <RotateHandle el={el} viewport={viewport} />
      {el.type === 'axis3d' && <ViewHandle el={el} viewport={viewport} />}
      {el.type === 'func' && <OriginMark p={toScreen(el.pos, viewport)} />}
      {resize &&
        handlesOf(el).map((h) => {
          const s = toScreen(handlePoint(box, h), viewport)
          return (
            <rect
              key={h}
              data-handle={h}
              x={s.x - SIZE / 2}
              y={s.y - SIZE / 2}
              width={SIZE}
              height={SIZE}
              fill="#ffffff"
              stroke="#0969da"
              strokeWidth={1}
              style={{ cursor: HANDLE_CURSOR[h] }}
            />
          )
        })}
    </g>
  )
}
