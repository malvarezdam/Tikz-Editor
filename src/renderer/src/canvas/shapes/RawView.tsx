import type { RawElement } from '@/model/types'
import { RAW_PT, rawBox } from '@/model/geom'
import { ptToPx, toScreen, type Viewport } from '../viewport'

/** Rótulo de un bloque de código TikZ sin convertir: su dibujo solo se ve al compilar. */
export default function RawView({ el, viewport }: { el: RawElement; viewport: Viewport }) {
  const b = rawBox(el)
  const p = toScreen({ x: b.minX, y: b.maxY }, viewport)
  const q = toScreen({ x: b.maxX, y: b.minY }, viewport)
  return (
    <g data-id={el.id}>
      <title>{el.reason}</title>
      <rect
        x={p.x}
        y={p.y}
        width={q.x - p.x}
        height={q.y - p.y}
        rx={3}
        fill="#fff8c5"
        fillOpacity={0.75}
        stroke="#9a6700"
        strokeDasharray="4 3"
      />
      <text
        x={(p.x + q.x) / 2}
        y={(p.y + q.y) / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={ptToPx(RAW_PT, viewport.zoom)}
        fontFamily="Consolas, monospace"
        fill="#633c01"
      >
        {el.label}
      </text>
    </g>
  )
}
