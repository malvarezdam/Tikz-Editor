import { useMemo } from 'react'
import type { FontSize, TextAnchor } from '@/model/types'
import { FONT_PT } from '@/model/defaults'
import { hasMath, renderLabel } from '../latex'
import { ptToPx } from '../viewport'

export const FONT_FAMILY = 'KaTeX_Main, "Latin Modern Roman", "Times New Roman", serif'

const ANCHOR_SVG: Record<
  TextAnchor,
  { textAnchor: 'start' | 'middle' | 'end'; baseline: 'hanging' | 'central' | 'alphabetic' }
> = {
  center: { textAnchor: 'middle', baseline: 'central' },
  north: { textAnchor: 'middle', baseline: 'hanging' },
  south: { textAnchor: 'middle', baseline: 'alphabetic' },
  east: { textAnchor: 'end', baseline: 'central' },
  west: { textAnchor: 'start', baseline: 'central' },
  'north east': { textAnchor: 'end', baseline: 'hanging' },
  'north west': { textAnchor: 'start', baseline: 'hanging' },
  'south east': { textAnchor: 'end', baseline: 'alphabetic' },
  'south west': { textAnchor: 'start', baseline: 'alphabetic' }
}

interface Props {
  /** Punto de anclaje en píxeles de pantalla */
  x: number
  y: number
  text: string
  fontSize: FontSize
  anchor: TextAnchor
  color: string
  opacity: number
  zoom: number
}

/** Texto del lienzo. Sin fórmulas: `<text>` de SVG. Con `$...$` o varias líneas: HTML de KaTeX dentro de un foreignObject. */
export default function TextView({ x, y, text, fontSize, anchor, color, opacity, zoom }: Props) {
  const px = ptToPx(FONT_PT[fontSize], zoom)
  const html = useMemo(() => (hasMath(text) || text.includes('\n') ? renderLabel(text) : null), [text])

  if (html === null) {
    const a = ANCHOR_SVG[anchor]
    return (
      <text
        x={x}
        y={y}
        textAnchor={a.textAnchor}
        dominantBaseline={a.baseline}
        fontSize={px}
        fontFamily={FONT_FAMILY}
        fill={color}
        opacity={opacity}
      >
        {text}
      </text>
    )
  }

  // El div se desplaza para que el punto `anchor` de su caja quede en (x, y).
  const tx = anchor.includes('west') ? '0%' : anchor.includes('east') ? '-100%' : '-50%'
  const ty = anchor.includes('north') ? '0%' : anchor.includes('south') ? '-100%' : '-50%'
  return (
    <foreignObject x={x} y={y} width={1} height={1} overflow="visible" pointerEvents="none">
      <div
        className="label"
        style={{
          width: 'max-content',
          transform: `translate(${tx}, ${ty})`,
          fontSize: px,
          fontFamily: FONT_FAMILY,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          textAlign: 'center',
          color,
          opacity
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </foreignObject>
  )
}
