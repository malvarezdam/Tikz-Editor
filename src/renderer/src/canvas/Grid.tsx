import type { ReactElement } from 'react'
import { PX_PER_CM, toModel, type Viewport } from './viewport'

interface Props {
  viewport: Viewport
  width: number
  height: number
  /** Paso de la rejilla fina, o null para ver solo los ejes. */
  step: number | null
}

const MIN_SPACING_PX = 8

export default function Grid({ viewport, width, height, step }: Props) {
  const scale = PX_PER_CM * viewport.zoom
  const tl = toModel({ x: 0, y: 0 }, viewport) // esquina superior izquierda (y máxima)
  const br = toModel({ x: width, y: height }, viewport) // esquina inferior derecha (y mínima)
  const lines: ReactElement[] = []

  function addLines(stepCm: number, color: string, prefix: string): void {
    if (stepCm * scale < MIN_SPACING_PX) return
    for (let i = Math.ceil(tl.x / stepCm); i <= Math.floor(br.x / stepCm); i++) {
      const sx = viewport.panX + i * stepCm * scale
      lines.push(<line key={`${prefix}x${i}`} x1={sx} y1={0} x2={sx} y2={height} stroke={color} />)
    }
    for (let i = Math.ceil(br.y / stepCm); i <= Math.floor(tl.y / stepCm); i++) {
      const sy = viewport.panY - i * stepCm * scale
      lines.push(<line key={`${prefix}y${i}`} x1={0} y1={sy} x2={width} y2={sy} stroke={color} />)
    }
  }

  if (step !== null) {
    addLines(step, '#eef1f4', 'm') // rejilla fina (paso de imán)
    addLines(1, '#d8dde3', 'M') // rejilla de 1 cm
  }
  // ejes x=0 e y=0
  lines.push(<line key="ax" x1={0} y1={viewport.panY} x2={width} y2={viewport.panY} stroke="#9aa4ae" />)
  lines.push(<line key="ay" x1={viewport.panX} y1={0} x2={viewport.panX} y2={height} stroke="#9aa4ae" />)

  return (
    <g pointerEvents="none" shapeRendering="crispEdges">
      {lines}
    </g>
  )
}
