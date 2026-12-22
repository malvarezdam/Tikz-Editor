// Mapas de colores de pgfplots, con los mismos colores y posiciones.
import type { ColorMap } from './types'
import { tr } from '../../../shared/i18n'

type Stop = [at: number, r: number, g: number, b: number]

/** Colores repartidos por igual, en 0…255. */
const even = (list: [number, number, number][]): Stop[] => list.map(([r, g, b], i) => [i, r, g, b])

export const COLORMAPS: Record<ColorMap, { label: string; stops: Stop[] }> = {
  viridis: {
    label: 'Viridis',
    stops: even(
      (
        [
          [0.267, 0.00487, 0.32942],
          [0.28192, 0.08966, 0.41241],
          [0.28026, 0.1657, 0.4765],
          [0.26366, 0.23763, 0.51877],
          [0.23744, 0.3052, 0.54192],
          [0.20862, 0.36775, 0.55267],
          [0.18225, 0.42618, 0.55711],
          [0.1592, 0.48224, 0.55807],
          [0.13777, 0.53749, 0.5549],
          [0.12115, 0.59274, 0.54465],
          [0.12808, 0.64775, 0.5235],
          [0.18065, 0.7014, 0.48819],
          [0.27415, 0.75198, 0.4366],
          [0.39517, 0.79747, 0.36775],
          [0.53561, 0.83578, 0.2819],
          [0.68895, 0.86545, 0.18272],
          [0.84557, 0.88733, 0.0997],
          [0.99324, 0.90616, 0.14394]
        ] as [number, number, number][]
      ).map(([r, g, b]) => [r * 255, g * 255, b * 255])
    )
  },
  hot: {
    label: tr('Azul, amarillo y rojo'),
    stops: even([
      [0, 0, 255],
      [255, 255, 0],
      [255, 127.5, 0],
      [255, 0, 0]
    ])
  },
  jet: {
    label: tr('Arcoíris'),
    stops: [
      [0, 0, 0, 128],
      [1, 0, 0, 255],
      [3, 0, 255, 255],
      [5, 255, 255, 0],
      [7, 255, 0, 0],
      [8, 128, 0, 0]
    ]
  },
  bluered: {
    label: tr('Azul a rojo'),
    stops: even([
      [0, 0, 180],
      [0, 255, 255],
      [100, 255, 0],
      [255, 255, 0],
      [255, 0, 0],
      [128, 0, 0]
    ])
  },
  cool: {
    label: tr('Blanco, azul y magenta'),
    stops: even([
      [255, 255, 255],
      [0, 128, 255],
      [255, 0, 255]
    ])
  },
  greenyellow: {
    label: tr('Verde a amarillo'),
    stops: even([
      [0, 128, 0],
      [255, 255, 0]
    ])
  },
  redyellow: {
    label: tr('Rojo a amarillo'),
    stops: even([
      [255, 0, 0],
      [255, 255, 0]
    ])
  },
  blackwhite: {
    label: tr('Negro a blanco'),
    stops: even([
      [0, 0, 0],
      [255, 255, 255]
    ])
  }
}

/** Color `#rrggbb` del mapa en `t` (0…1). `dark` = mezclado con negro, como los bordes de las caras (0.8 = 80 %). */
export function mapColor(map: ColorMap, t: number, dark = 1): string {
  const { stops } = COLORMAPS[map]
  const at = Math.min(Math.max(t, 0), 1) * stops[stops.length - 1][0]
  const i = Math.max(
    1,
    stops.findIndex((s) => s[0] >= at)
  )
  const [a, b] = [stops[i - 1], stops[i]]
  const k = (at - a[0]) / (b[0] - a[0])
  const hex = (c: 1 | 2 | 3): string =>
    Math.round((a[c] + (b[c] - a[c]) * k) * dark)
      .toString(16)
      .padStart(2, '0')
  return `#${hex(1)}${hex(2)}${hex(3)}`
}
