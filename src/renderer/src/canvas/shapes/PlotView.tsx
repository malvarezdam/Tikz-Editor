import type { AxisElement, Plot, PlotMark, Point } from '@/model/types'
import { axisLimits, plotGeom, polarRadius } from '@/model/axis'
import { areaBase, barRects, between, closesDown } from '@/model/plots'
import { piecePath } from '@/model/funcgeom'
import { shapeProps } from '../ElementView'
import { ptToPx, toScreen, type Viewport } from '../viewport'

/** Radio de las marcas de pgfplots, en pt. */
const MARK_PT = 2

/** Trazo SVG de una marca de radio `r` en `p` (mismas formas que TikZ). */
function markPath(mark: PlotMark, p: Point, r: number): string {
  const at = (dx: number, dy: number): string => `${p.x + dx * r} ${p.y + dy * r}`
  const c = Math.cos(Math.PI / 6)
  switch (mark.replace('*', '')) {
    case 'square':
      return `M${at(-1, -1)} L${at(1, -1)} L${at(1, 1)} L${at(-1, 1)} Z`
    case 'triangle':
      return `M${at(0, -1)} L${at(c, 0.5)} L${at(-c, 0.5)} Z`
    case 'diamond':
      return `M${at(0, -1)} L${at(0.75, 0)} L${at(0, 1)} L${at(-0.75, 0)} Z`
    case 'x':
      return `M${at(-0.707, -0.707)} L${at(0.707, 0.707)} M${at(-0.707, 0.707)} L${at(0.707, -0.707)}`
    case '+':
      return `M${at(-1, 0)} L${at(1, 0)} M${at(0, -1)} L${at(0, 1)}`
    default:
      return `M${at(-1, 0)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`
  }
}

/** Marcas y línea de un gráfico por separado: la línea se recorta a los ejes; las marcas del borde salen enteras. */
export function PlotMarks({ plot, pts, zoom }: { plot: Pick<Plot, 'mark' | 'style'>; pts: Point[]; zoom: number }) {
  if (plot.mark === 'none') return null
  const r = ptToPx(MARK_PT, zoom)
  const s = shapeProps({ ...plot.style, dash: 'solid' }, zoom)
  return (
    <path
      d={pts.map((p) => markPath(plot.mark, p, r)).join(' ')}
      {...s}
      fill={plot.mark.endsWith('*') ? s.stroke : 'none'}
    />
  )
}

/** Un gráfico dentro de sus ejes. `clip` = id del recorte a la caja. `marks`: solo sus marcas, que van encima de todo. */
export default function PlotView({
  plot,
  axis,
  viewport,
  clip,
  marks = false
}: {
  plot: Plot
  axis: AxisElement
  viewport: Viewport
  clip: string
  marks?: boolean
}) {
  const { zoom } = viewport
  const o = { x: axis.center.x - axis.w / 2, y: axis.center.y - axis.h / 2 }
  const screen = (p: Point): Point => toScreen({ x: o.x + p.x, y: o.y + p.y }, viewport)
  const clipPath = `url(#${clip})`
  if (marks && (plot.kind === 'between' || plot.bar || plot.mark === 'none')) return null

  if (plot.kind === 'between') {
    const b = between(plot, axis)
    if (typeof b === 'string' || plot.style.fill === null) return null
    const bottom = piecePath(b.bottom.map(screen).reverse(), b.b?.smooth ?? false)
    return (
      <path
        d={`${piecePath(b.top.map(screen), b.a.smooth)} L${bottom.slice(1)} Z`}
        {...shapeProps({ ...plot.style, stroke: null }, zoom)}
        clipPath={clipPath}
      />
    )
  }
  if (plot.style.stroke === null) return null
  if (plot.kind === 'data' && plot.bar) {
    const d = barRects(plot, axis).map((r) => {
      const [p, q] = [screen({ x: r.x, y: r.y }), screen({ x: r.x + r.w, y: r.y + r.h })]
      return `M${p.x} ${p.y} L${q.x} ${p.y} L${q.x} ${q.y} L${p.x} ${q.y} Z`
    })
    return <path d={d.join(' ')} {...shapeProps(plot.style, zoom)} clipPath={clipPath} />
  }

  const g = plotGeom(plot, axis)
  const l = axisLimits(axis)
  if (!g || !l) return null
  const eps = 1e-6
  const r = polarRadius(axis)
  const inside = (p: Point): boolean =>
    axis.polar
      ? Math.hypot(p.x - axis.w / 2, p.y - axis.h / 2) <= r + eps
      : p.x >= -eps && p.x <= axis.w + eps && p.y >= -eps && p.y <= axis.h + eps
  const base = areaBase(axis, l)
  /** Con relleno, la línea baja hasta el eje y se cierra. */
  const trace = (pts: Point[]): string => {
    const d = piecePath(pts.map(screen), plot.smooth)
    if (plot.style.fill === null || !closesDown(plot, axis)) return d
    const [a, z] = [screen({ x: pts[0].x, y: base }), screen({ x: pts[pts.length - 1].x, y: base })]
    return `${d} L${z.x} ${z.y} L${a.x} ${a.y} Z`
  }
  if (marks)
    return <PlotMarks plot={plot} pts={g.pieces.flatMap((s) => s.pts.filter(inside).map(screen))} zoom={zoom} />
  if (!plot.line) return null
  return (
    <g clipPath={clipPath}>
      <path d={g.pieces.map((s) => trace(s.pts)).join(' ')} {...shapeProps(plot.style, zoom)} strokeLinejoin="round" />
    </g>
  )
}
