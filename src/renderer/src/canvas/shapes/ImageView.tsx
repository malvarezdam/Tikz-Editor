import type { ImageElement } from '@/model/types'
import { cmToPx, toScreen, type Viewport } from '../viewport'
import { tr } from '../../../../shared/i18n'

interface Props {
  el: ImageElement
  viewport: Viewport
  paint: React.SVGProps<SVGRectElement>
}

/** Imagen con su fondo y su marco, que en TikZ quedan detrás de ella. Si falta el archivo, un hueco con su nombre. */
export default function ImageView({ el, viewport, paint }: Props) {
  const c = toScreen(el.center, viewport)
  const w = cmToPx(el.w, viewport.zoom)
  const h = cmToPx(el.h, viewport.zoom)
  const box = { x: c.x - w / 2, y: c.y - h / 2, width: w, height: h }
  const { opacity, ...frame } = paint
  const name = el.file.replace(/^.*[\\/]/, '')
  return (
    <g data-id={el.id} transform={el.rotate ? `rotate(${-el.rotate} ${c.x} ${c.y})` : undefined}>
      {(el.style.fill !== null || el.style.stroke !== null) && <rect {...box} {...frame} opacity={opacity} />}
      {el.data !== '' ? (
        <image {...box} href={el.data} preserveAspectRatio="none" opacity={opacity} />
      ) : (
        <>
          <title>{tr('Falta esta imagen: elígela en el panel de propiedades')}</title>
          <rect {...box} fill="#eaeef2" fillOpacity={0.6} stroke="#57606a" strokeDasharray="4 3" />
          <text
            x={c.x}
            y={c.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={Math.min(h / 3, (1.6 * w) / Math.max(name.length, 1), 14 * viewport.zoom)}
            fill="#57606a"
          >
            {name}
          </text>
        </>
      )}
    </g>
  )
}
