import type { ArcElement, DotElement, GridElement } from '@/model/types'
import { arcPoints, gridBox, gridLines, polar } from '@/model/miscgeom'
import { cmToPx, ptToPx, toScreen, type Viewport } from '../viewport'
import { Tip, type Paint } from './PathView'
import TextView from './TextView'

/** Separación en px (al 100 %) entre el punto y su etiqueta (arriba a la derecha, como `node[above right]`). */
const LABEL_GAP = 3

interface Props {
  el: ArcElement | DotElement | GridElement
  viewport: Viewport
  paint: Paint
}

/**
 * Trazo SVG del arco (en pantalla), en tramos de ≤ 180° porque un comando `A` de SVG no puede dar la vuelta entera.
 * La pantalla tiene el eje y hacia abajo: un arco antihorario del modelo es sweep-flag 0.
 */
function arcPath(el: ArcElement, v: Viewport): string {
  const sweep = el.end - el.start
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / 180))
  const r = cmToPx(el.r, v.zoom)
  const flag = sweep > 0 ? 0 : 1
  const s0 = toScreen(polar(el.center, el.r, el.start), v)
  let d = el.sector ? `M${toScreen(el.center, v).x} ${toScreen(el.center, v).y} L${s0.x} ${s0.y}` : `M${s0.x} ${s0.y}`
  for (let i = 1; i <= n; i++) {
    const p = toScreen(polar(el.center, el.r, el.start + (sweep * i) / n), v)
    d += ` A${r} ${r} 0 0 ${flag} ${p.x} ${p.y}`
  }
  return el.sector ? `${d} Z` : d
}

/** Arco, punto o rejilla. */
export default function MiscView({ el, viewport, paint }: Props) {
  const { zoom } = viewport
  if (el.type === 'arc') {
    // Las puntas siguen la tangente: se apuntan desde el punto vecino del arco muestreado.
    const pts = arcPoints(el).map((p) => toScreen(p, viewport))
    const last = pts.length - 1
    const color = el.style.stroke ?? 'none'
    return (
      <g data-id={el.id}>
        <path d={arcPath(el, viewport)} {...paint} strokeLinejoin="round" />
        {!el.sector && el.style.stroke !== null && (
          <g opacity={paint.opacity}>
            <Tip
              kind={el.style.arrowStart}
              tip={pts[0]}
              from={pts[1]}
              lw={el.style.lineWidth}
              zoom={zoom}
              color={color}
            />
            <Tip
              kind={el.style.arrowEnd}
              tip={pts[last]}
              from={pts[last - 1]}
              lw={el.style.lineWidth}
              zoom={zoom}
              color={color}
            />
          </g>
        )}
      </g>
    )
  }
  if (el.type === 'dot') {
    const c = toScreen(el.pos, viewport)
    const r = ptToPx(el.size, zoom)
    return (
      <g data-id={el.id}>
        <circle cx={c.x} cy={c.y} r={r} {...paint} />
        {el.text !== '' && (
          <TextView
            x={c.x + LABEL_GAP * viewport.zoom}
            y={c.y - LABEL_GAP * viewport.zoom}
            text={el.text}
            fontSize={el.fontSize}
            anchor="south west"
            color={el.style.textColor}
            opacity={el.style.opacity}
            zoom={zoom}
          />
        )}
      </g>
    )
  }
  // Rejilla: una línea por múltiplo del paso dentro de la caja; sin relleno.
  const b = gridBox(el)
  const { xs, ys } = gridLines(el)
  const tl = toScreen({ x: b.minX, y: b.maxY }, viewport)
  const br = toScreen({ x: b.maxX, y: b.minY }, viewport)
  const v = xs.map((x) => `M${toScreen({ x, y: 0 }, viewport).x} ${tl.y} V${br.y}`)
  const h = ys.map((y) => `M${tl.x} ${toScreen({ x: 0, y }, viewport).y} H${br.x}`)
  return (
    <g data-id={el.id}>
      <path d={[...v, ...h].join(' ')} {...paint} fill="none" />
    </g>
  )
}
