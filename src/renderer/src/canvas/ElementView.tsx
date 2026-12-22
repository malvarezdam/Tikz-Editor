import type { Element, Style } from '@/model/types'
import { cmToPx, ptToPx, toScreen, type Viewport } from './viewport'
import TextView from './shapes/TextView'
import PathView from './shapes/PathView'
import MiscView from './shapes/MiscView'
import FuncView from './shapes/FuncView'
import Axis3DView from './shapes/Axis3DView'
import AxisView from './shapes/AxisView'
import ImageView from './shapes/ImageView'
import SymbolView from './shapes/SymbolView'
import RawView from './shapes/RawView'

/** Giro SVG alrededor de (x, y) en pantalla. En pantalla el eje y va hacia abajo: el ángulo cambia de signo. */
function rotation(rotate: number | undefined, x: number, y: number): string | undefined {
  return rotate ? `rotate(${-rotate} ${x} ${y})` : undefined
}

export function shapeProps(style: Style, zoom: number) {
  const w = Math.max(ptToPx(style.lineWidth, zoom), 0.5)
  let strokeDasharray: string | undefined
  switch (style.dash) {
    case 'solid':
      strokeDasharray = undefined
      break
    case 'dashed':
      strokeDasharray = `${6 * w} ${4 * w}`
      break
    case 'dotted':
      strokeDasharray = `${w} ${3 * w}`
      break
    case 'dashdot':
      strokeDasharray = `${6 * w} ${3 * w} ${w} ${3 * w}`
      break
  }
  return {
    stroke: style.stroke ?? 'none',
    strokeWidth: w,
    fill: style.fill ?? 'none',
    opacity: style.opacity,
    strokeDasharray
  }
}

export default function ElementView({ el, viewport }: { el: Element; viewport: Viewport }) {
  if (el.hidden) return null
  const { zoom } = viewport

  switch (el.type) {
    case 'rect': {
      const c = toScreen(el.center, viewport)
      const w = cmToPx(el.w, zoom)
      const h = cmToPx(el.h, zoom)
      const r = cmToPx(el.radius, zoom)
      return (
        <g data-id={el.id} transform={rotation(el.rotate, c.x, c.y)}>
          <rect x={c.x - w / 2} y={c.y - h / 2} width={w} height={h} rx={r} ry={r} {...shapeProps(el.style, zoom)} />
          {el.text !== '' && (
            <TextView
              x={c.x}
              y={c.y}
              text={el.text}
              fontSize={el.fontSize}
              anchor="center"
              color={el.style.textColor}
              opacity={el.style.opacity}
              zoom={zoom}
            />
          )}
        </g>
      )
    }
    case 'ellipse': {
      const c = toScreen(el.center, viewport)
      return (
        <g data-id={el.id} transform={rotation(el.rotate, c.x, c.y)}>
          <ellipse
            cx={c.x}
            cy={c.y}
            rx={cmToPx(el.rx, zoom)}
            ry={cmToPx(el.ry, zoom)}
            {...shapeProps(el.style, zoom)}
          />
          {el.text !== '' && (
            <TextView
              x={c.x}
              y={c.y}
              text={el.text}
              fontSize={el.fontSize}
              anchor="center"
              color={el.style.textColor}
              opacity={el.style.opacity}
              zoom={zoom}
            />
          )}
        </g>
      )
    }
    case 'text': {
      const p = toScreen(el.pos, viewport)
      return (
        <g data-id={el.id} transform={rotation(el.rotate, p.x, p.y)}>
          <TextView
            x={p.x}
            y={p.y}
            text={el.text}
            fontSize={el.fontSize}
            anchor={el.anchor}
            color={el.style.textColor}
            opacity={el.style.opacity}
            zoom={zoom}
          />
        </g>
      )
    }
    case 'line':
    case 'curve':
    case 'connector':
      return <PathView el={el} viewport={viewport} paint={shapeProps(el.style, zoom)} />
    case 'arc':
    case 'dot':
    case 'grid':
      return <MiscView el={el} viewport={viewport} paint={shapeProps(el.style, zoom)} />
    case 'func':
      return <FuncView el={el} viewport={viewport} paint={shapeProps(el.style, zoom)} />
    case 'axis3d':
      return <Axis3DView el={el} viewport={viewport} />
    case 'axis':
      return <AxisView el={el} viewport={viewport} />
    case 'image':
      return <ImageView el={el} viewport={viewport} paint={shapeProps(el.style, zoom)} />
    case 'symbol':
      return <SymbolView el={el} viewport={viewport} paint={shapeProps(el.style, zoom)} />
    case 'raw':
      return <RawView el={el} viewport={viewport} />
  }
}
