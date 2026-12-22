import type { ReactNode } from 'react'
import type { LegendPos } from '@/model/types'

/** Margen interior de un nodo de pgfplots (`inner sep`), en em. */
export const SEP = 0.333
/** Media altura de una cifra, en em: del borde del nodo al centro de su texto. */
export const HALF = 0.33

/** Ancho aproximado de un texto en em, contando una fórmula por lo que se ve y no por su código. */
export function widthEm(text: string): number {
  const seen = text
    .replace(/\\(sin|cos|tan|ln|log|exp|sinh|cosh|tanh)\b/g, '$1')
    .replace(/\\[a-zA-Z]+/g, 'm')
    .replace(/[${}^_\\]/g, '')
  let w = 0
  for (const ch of seen) w += /[.,;:il' ]/.test(ch) ? 0.28 : /[mM−+=<>-]/.test(ch) ? 0.78 : 0.5
  return w
}

export interface LegendRow {
  id: string
  legend: string
  /** Muestra del gráfico: empieza en `x`, centrada en `y`, y ocupa el ancho `image` del cuadro. */
  image: (x: number, y: number) => ReactNode
  /** Lo que la muestra ocupa por encima y por debajo de su texto, si es más alta que él (px). */
  size?: { up: number; down: number }
}

interface Props {
  rows: LegendRow[]
  pos: LegendPos
  /** Caja de los ejes, en px. */
  box: { left: number; top: number; w: number; h: number }
  /** Ancho de las muestras, en px. */
  image: number
  em: number
  pt: number
  /** Por defecto, centrada en la esquina (ejes polares). */
  corner?: boolean
  text: (key: string, x: number, y: number, s: string) => ReactNode
}

/** Cuadro de la leyenda: una fila por gráfico con nombre, en la esquina `pos`. */
export default function LegendBox({ rows, pos, box, image, em, pt, corner = false, text }: Props) {
  if (rows.length === 0) return null
  const textW = em * Math.max(...rows.map((p) => widthEm(p.legend))) + 4 * pt
  const rowH = 0.82 * em + 4 * pt
  const w = image + textW + 6 * pt
  const up = rows.map((p) => Math.max(rowH / 2, p.size?.up ?? 0))
  const heights = rows.map((p, i) => up[i] + Math.max(rowH / 2, p.size?.down ?? 0))
  const h = heights.reduce((a, b) => a + b, 0) + 4 * pt
  // Por defecto la leyenda va al 98 %; con `legend pos`, al 97 %.
  const m = pos === 'north east' ? 0.02 : 0.03
  const x =
    pos === 'outer north east'
      ? box.left + 1.03 * box.w
      : pos.includes('west')
        ? box.left + m * box.w
        : box.left + (1 - m) * box.w - (corner ? w / 2 : w)
  const y =
    pos === 'outer north east'
      ? box.top
      : pos.includes('north')
        ? box.top + m * box.h - (corner ? h / 2 : 0)
        : box.top + (1 - m) * box.h - h
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#ffffff" stroke="#000000" strokeWidth={Math.max(0.4 * pt, 0.5)} />
      {rows.map((p, i) => {
        const cy = y + 2 * pt + heights.slice(0, i).reduce((a, b) => a + b, 0) + up[i]
        const x0 = x + 3 * pt
        return (
          <g key={p.id}>
            {p.image(x0, cy)}
            {text(p.id, x0 + image + textW / 2, cy, p.legend)}
          </g>
        )
      })}
    </g>
  )
}
