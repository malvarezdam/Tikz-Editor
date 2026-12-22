import { pinPoint, symbolDef } from '@/symbols/symbol'
import { useDoc } from '@/store/doc'
import { toScreen, type Viewport } from './viewport'

/** Terminales de los símbolos, a la vista mientras se dibuja un cable. */
export default function Pins({ viewport }: { viewport: Viewport }) {
  const elements = useDoc((s) => s.doc.elements)
  return (
    <g pointerEvents="none" fill="#ffffff" stroke="#0969da" strokeWidth={1.5}>
      {elements.map((el) =>
        el.type !== 'symbol' || el.hidden
          ? null
          : Object.keys(symbolDef(el).pins).map((pin) => {
              const p = toScreen(pinPoint(el, pin), viewport)
              return <circle key={el.id + pin} cx={p.x} cy={p.y} r={4} />
            })
      )}
    </g>
  )
}
