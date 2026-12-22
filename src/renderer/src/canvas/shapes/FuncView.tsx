import type { FuncElement } from '@/model/types'
import { EMPTY_HALF_CM, funcPieces, piecePath } from '@/model/funcgeom'
import { cmToPx, toScreen, type Viewport } from '../viewport'
import { Tip, type Paint } from './PathView'
import TextView from './TextView'

/** Separación en px (al 100 %) entre el final de la curva y su etiqueta (como `node[right]`). */
const LABEL_GAP = 4

/** Gráfica de una función: un trazo por tramo. Como en TikZ, las puntas de flecha van solo en el último tramo. */
export default function FuncView({ el, viewport, paint }: { el: FuncElement; viewport: Viewport; paint: Paint }) {
  const pieces = funcPieces(el).map((pts) => pts.map((p) => toScreen(p, viewport)))
  if (pieces.length === 0) {
    // Nada que dibujar en este dominio: un recuadro para poder seleccionarla y corregirla (no se exporta).
    const c = toScreen(el.pos, viewport)
    const h = cmToPx(EMPTY_HALF_CM, viewport.zoom)
    return (
      <g data-id={el.id}>
        <rect x={c.x - h} y={c.y - h} width={2 * h} height={2 * h} fill="none" stroke="#cf222e" strokeDasharray="4 3" />
        <text x={c.x} y={c.y} fill="#cf222e" fontSize={12} textAnchor="middle" dominantBaseline="central">
          f(x)
        </text>
      </g>
    )
  }
  const last = pieces[pieces.length - 1]
  const n = last.length - 1
  const tip = { lw: el.style.lineWidth, zoom: viewport.zoom, color: el.style.stroke ?? 'none' }
  return (
    <g data-id={el.id}>
      <path d={pieces.map((p) => piecePath(p, el.smooth)).join(' ')} {...paint} strokeLinejoin="round" />
      {el.style.stroke !== null && (
        <g opacity={paint.opacity}>
          <Tip kind={el.style.arrowStart} tip={last[0]} from={last[1]} {...tip} />
          <Tip kind={el.style.arrowEnd} tip={last[n]} from={last[n - 1]} {...tip} />
        </g>
      )}
      {el.text !== '' && (
        <TextView
          x={last[n].x + LABEL_GAP * viewport.zoom}
          y={last[n].y}
          text={el.text}
          fontSize={el.fontSize}
          anchor="west"
          color={el.style.textColor}
          opacity={el.style.opacity}
          zoom={viewport.zoom}
        />
      )}
    </g>
  )
}
