import type { SymbolElement } from '@/model/types'
import { LABEL_GAP_CM, labelSpot, symbolDef, symbolPoint } from '@/symbols/symbol'
import { svgPath } from '@/symbols/shape'
import { cmToPx, toScreen, type Viewport } from '../viewport'
import type { Paint } from './PathView'
import TextView from './TextView'

interface Props {
  el: SymbolElement
  viewport: Viewport
  paint: Paint
}

/** Símbolo de la biblioteca. Los puntos se transforman uno a uno: el grosor no se estira y las letras no giran. */
export default function SymbolView({ el, viewport, paint }: Props) {
  const s = symbolDef(el)
  const at = (p: { x: number; y: number }) => toScreen(symbolPoint(el, p), viewport)
  const color = el.style.stroke ?? '#000000'
  const line = { ...paint, stroke: color }
  const gap = cmToPx(LABEL_GAP_CM, viewport.zoom)
  const { at: spot, anchor } = labelSpot(el)
  const p = toScreen(spot, viewport)
  const dx = anchor.includes('west') ? gap : anchor.includes('east') ? -gap : 0
  const dy = anchor.includes('north') ? gap : anchor.includes('south') ? -gap : 0
  return (
    <g data-id={el.id}>
      {s.body && <path d={svgPath(s.body, at)} {...line} />}
      {s.draw && <path d={svgPath(s.draw, at)} {...line} fill="none" />}
      {s.solid && <path d={svgPath(s.solid, at)} fill={color} stroke="none" opacity={paint.opacity} />}
      {s.texts?.map(([x, y, text, size], i) => {
        const q = at({ x, y })
        return (
          <TextView
            key={i}
            x={q.x}
            y={q.y}
            text={text}
            fontSize={size ?? 'normalsize'}
            anchor="center"
            color={color}
            opacity={el.style.opacity}
            zoom={viewport.zoom}
          />
        )
      })}
      {el.text !== '' && (
        <TextView
          x={p.x + dx}
          y={p.y + dy}
          text={el.text}
          fontSize={el.fontSize}
          anchor={anchor}
          color={el.style.textColor}
          opacity={1}
          zoom={viewport.zoom}
        />
      )}
    </g>
  )
}
