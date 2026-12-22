import { useMemo, type ReactNode } from 'react'
import type { Axis3DElement, Plot3, Point, TextAnchor } from '@/model/types'
import {
  backEdges,
  backFaces,
  cubeCm,
  DIRS,
  hull,
  inward,
  labelEdge,
  length,
  limits3,
  outward,
  outwardMiddle,
  ticks3,
  toCm3,
  viewOf,
  type Dir,
  type Limits3
} from '@/model/axis3d'
import { hasLegend, tickSet } from '@/model/axis'
import { COLORMAPS, mapColor } from '@/model/colormap'
import { FONT_PT } from '@/model/defaults'
import { piecePath } from '@/model/funcgeom'
import { cellsOf, curveOf, metaRange, surfaceOf, usesMap } from '@/math/sample3d'
import { shapeProps } from '../ElementView'
import { cmToPx, ptToPx, toScreen, type Viewport } from '../viewport'
import LegendBox, { HALF, SEP, widthEm } from './LegendBox'
import { Tip } from './PathView'
import { PlotMarks } from './PlotView'
import TextView from './TextView'

/** Largo de una marca, en cm de papel. */
const TICK_CM = 0.15
/** Escala de colores: ancho y separación, en cm. */
const BAR_CM = 0.5
const BAR_GAP_CM = 0.3

/** Un texto con su centro ya calculado. */
interface Label {
  key: string
  x: number
  y: number
  text: string
  turn?: boolean
  /** Es el nombre de un eje. */
  name?: boolean
}

/** Ejes 3D de pgfplots: cubo proyectado, superficies, curvas, puntos y etiquetas, colocados como en el PDF. */
export default function Axis3DView({ el, viewport }: { el: Axis3DElement; viewport: Viewport }) {
  const { zoom } = viewport
  const l = limits3(el)
  const c = toScreen(el.center, viewport)
  const [w, h] = [cmToPx(el.w, zoom), cmToPx(el.h, zoom)]
  const box = { left: c.x - w / 2, top: c.y - h / 2, w, h }
  const area = { x: box.left, y: box.top, width: w, height: h }
  if (!l) return <rect data-id={el.id} {...area} fill="none" stroke="#cf222e" strokeDasharray="4 3" />

  const em = ptToPx(FONT_PT[el.fontSize], zoom)
  const pt = ptToPx(1, zoom)
  const [sep, half] = [SEP * em, HALF * em]
  const v = viewOf(el)
  const st = el.style
  /** De cm desde la esquina inferior izquierda de la caja a pantalla. */
  const screen = (p: Point): Point => ({ x: box.left + cmToPx(p.x, zoom), y: box.top + h - cmToPx(p.y, zoom) })
  const at = (q: Record<Dir, number>): Point => screen(cubeCm(v, q))
  const seg = (a: Point, b: Point): string => `M${a.x} ${a.y} L${b.x} ${b.y}`
  const poly = (pts: Point[]): string => `M${pts.map((p) => `${p.x} ${p.y}`).join(' L')} Z`
  const frac = (d: Dir, n: number): number => (n - l[d][0]) / (l[d][1] - l[d][0])

  const middle = el.lines === 'middle'
  /** Por dónde pasan los ejes cruzados: el 0, o el límite más cercano. */
  const zero = Object.fromEntries(
    DIRS.map((d) => [d, frac(d, Math.min(Math.max(0, l[d][0]), l[d][1]))])
  ) as unknown as Record<Dir, number>
  const ticks = Object.fromEntries(
    DIRS.map((d) => {
      const set = ticks3(el, l, d, v)
      // Con los ejes cruzados, el 0 no lleva marca.
      return [d, middle ? { ...set, ticks: set.ticks.filter((t) => Math.abs(frac(d, t.v) - zero[d]) > 1e-5) } : set]
    })
  ) as unknown as Record<Dir, ReturnType<typeof ticks3>>
  const tick = cmToPx(TICK_CM, zoom)

  const grid = el.grid
    ? backFaces(v).flatMap(({ dir, at: side, spans }) =>
        spans.flatMap((d, i) =>
          ticks[d].ticks.map((t) => {
            const q = { [dir]: side, [d]: frac(d, t.v) }
            const across = spans[1 - i]
            return seg(
              at({ ...q, [across]: 0 } as Record<Dir, number>),
              at({ ...q, [across]: 1 } as Record<Dir, number>)
            )
          })
        )
      )
    : []
  const edges = backEdges(v).filter((e) => length(v, e.dir) > 1e-3)
  const lines = middle
    ? DIRS.filter((d) => length(v, d) > 1e-3).map((d) => [at({ ...zero, [d]: 0 }), at({ ...zero, [d]: 1 })] as const)
    : edges.map((e) => [at({ ...e.at, [e.dir]: 0 }), at({ ...e.at, [e.dir]: 1 })] as const)
  const marks = middle
    ? DIRS.flatMap((d) => {
        const o = outwardMiddle(v, d)
        return ticks[d].ticks.map((t) => {
          const p = at({ ...zero, [d]: frac(d, t.v) })
          const [x, y] = [(o.x * tick) / 2, (-o.y * tick) / 2]
          return seg({ x: p.x - x, y: p.y - y }, { x: p.x + x, y: p.y + y })
        })
      })
    : edges.flatMap((e) =>
        ticks[e.dir].ticks.flatMap((t) => {
          const p = at({ ...e.at, [e.dir]: frac(e.dir, t.v) })
          return inward(v, e).map((u) => seg(p, { x: p.x + u.x * tick, y: p.y - u.y * tick }))
        })
      )

  // Etiquetas. Un nodo se aparta de su punto en la dirección n lo justo para que su borde lo toque.
  const labels: Label[] = []
  if (el.lines !== 'none')
    for (const d of DIRS) {
      const e = labelEdge(v, d)
      if (!e && !middle) continue
      if (length(v, d) < 1e-3) continue
      const base = middle ? zero : e!.at
      const n = middle ? outwardMiddle(v, d) : outward(v, e!)
      const reach = (hw: number, hh: number): number =>
        Math.min(
          Math.abs(n.x) < 1e-6 ? Infinity : hw / Math.abs(n.x),
          Math.abs(n.y) < 1e-6 ? Infinity : hh / Math.abs(n.y)
        )
      const put = (key: string, k: number, dist: number, text: string, margin = sep, turn = false): void => {
        const p = at({ ...base, [d]: k })
        const [a, b] = [(em * widthEm(text)) / 2 + margin, half + margin]
        const t = dist + (turn ? reach(b, a) : reach(a, b))
        labels.push({ key, x: p.x + n.x * t, y: p.y - n.y * t, text, turn })
      }
      const out = middle ? tick / 2 : 0
      for (const t of ticks[d].ticks) put(`${d}${t.v}`, frac(d, t.v), out, t.label)
      const widest = Math.max(0, ...ticks[d].ticks.map((t) => widthEm(t.label)))
      const depth =
        ticks[d].ticks.length === 0
          ? 0
          : out + (em * widest + 2 * sep) * Math.abs(n.x) + 2 * (half + sep) * Math.abs(n.y)
      if (ticks[d].exp !== 0) {
        const text = `$\\cdot 10^{${ticks[d].exp}}$`
        if (d === 'z') put('ez', 1.2, 0, text, 0)
        else put(`e${d}`, 0.95, depth + 5 * pt, text, 0)
      }
      const name = el[`${d}Label`]
      if (name.trim() === '') continue
      if (!middle) {
        // En la vista de frente, el nombre de un eje vertical va girado como en 2D.
        put(`n${d}`, 0.5, depth, name, sep, d === 'z' || (d === 'y' && el.az === 0 && el.el === 90))
        continue
      }
      const p = at({ ...zero, [d]: 1 })
      labels.push(
        d === 'z'
          ? { key: 'nz', x: p.x + sep + (em * widthEm(name)) / 2, y: p.y + sep + half, text: name, name: true }
          : d === 'y'
            ? { key: 'ny', x: p.x - sep - (em * widthEm(name)) / 2, y: p.y, text: name, name: true }
            : { key: 'nx', x: p.x, y: p.y - sep - half, text: name, name: true }
      )
    }

  const meta = metaRange(el)
  const right = Math.max(box.left + w, ...labels.map((s) => s.x + (s.turn ? half : (em * widthEm(s.text)) / 2) + sep))
  const line = { ...shapeProps({ ...st, fill: null, opacity: 1 }, zoom), fill: 'none' }
  const text = (key: string, x: number, y: number, s: string, anchor: TextAnchor = 'center'): ReactNode => (
    <TextView
      key={key}
      x={x}
      y={y}
      text={s}
      fontSize={el.fontSize}
      anchor={anchor}
      color={st.textColor}
      opacity={1}
      zoom={zoom}
    />
  )
  const show = (s: Label): ReactNode =>
    s.turn ? (
      <g key={s.key} transform={`rotate(-90 ${s.x} ${s.y})`}>
        {text(s.key, s.x, s.y, s.text)}
      </g>
    ) : (
      text(s.key, s.x, s.y, s.text)
    )
  const clip = `clip-${el.id}`
  const border = poly(hull(v).map(screen))
  // Visto desde arriba o desde abajo, pgfplots pone los ejes encima.
  const onTop = length(v, 'z') < 1e-3
  const frame = el.lines !== 'none' && (
    <>
      <path d={marks.join(' ')} stroke="#808080" strokeWidth={Math.max(0.2 * pt, 0.5)} fill="none" />
      <path d={lines.map(([a, b]) => seg(a, b)).join(' ')} {...line} strokeLinecap="round" />
      {middle &&
        st.stroke !== null &&
        lines.map(([a, b], i) => (
          <Tip key={i} tip={b} from={a} kind="stealth" lw={st.lineWidth} zoom={zoom} color={st.stroke!} />
        ))}
    </>
  )

  return (
    <g data-id={el.id} opacity={st.opacity}>
      <clipPath id={clip}>
        <path d={border} />
      </clipPath>
      {/* Transparente: para que se pueda pulsar en toda la caja. */}
      <rect {...area} fill="transparent" />
      {st.fill !== null && el.lines !== 'none' && <path d={border} fill={st.fill} />}
      {el.lines !== 'none' && grid.length > 0 && (
        <path d={grid.join(' ')} stroke="#bfbfbf" strokeWidth={Math.max(0.4 * pt, 0.5)} fill="none" />
      )}
      {!onTop && frame}
      {/* Con los ejes cruzados, los gráficos tapan los números. */}
      {middle && labels.filter((s) => !s.name).map(show)}
      <g clipPath={`url(#${clip})`}>
        {el.plots.map((p) =>
          p.kind === 'surf' ? (
            <SurfaceView key={p.id} plot={p} el={el} viewport={viewport} meta={meta} />
          ) : (
            <CurveView key={p.id} plot={p} el={el} viewport={viewport} />
          )
        )}
      </g>
      {el.plots.map((p) => (
        <Marks3 key={p.id} plot={p} el={el} l={l} viewport={viewport} />
      ))}
      {onTop && frame}
      {labels.filter((s) => !middle || s.name).map(show)}
      {el.title.trim() !== '' && text('t', c.x, box.top - 6 * pt - sep - half, el.title)}
      {el.colorbar && meta && usesMap(el) && (
        <ColorBar
          el={el}
          meta={meta}
          x={right + cmToPx(BAR_GAP_CM, zoom)}
          top={box.top}
          h={h}
          zoom={zoom}
          sep={sep}
          text={text}
        />
      )}
      {hasLegend(el) && (
        <LegendBox
          pos={el.legendPos}
          box={box}
          image={cmToPx(0.6, zoom)}
          em={em}
          pt={pt}
          text={(key, x, y, s) => text(`l${key}`, x, y, s)}
          rows={el.plots
            .filter((p) => p.legend.trim() !== '' && (p.kind === 'surf' || p.style.stroke !== null))
            .map((p) => ({
              id: p.id,
              legend: p.legend,
              size: p.kind === 'surf' ? { up: cmToPx(0.331, zoom), down: cmToPx(0.214, zoom) } : undefined,
              image: (x, y) =>
                p.kind === 'surf' ? (
                  <Patch plot={p} el={el} x={x} y={y} zoom={zoom} />
                ) : (
                  <>
                    {p.line && (
                      <path d={`M${x} ${y} h${cmToPx(0.6, zoom)}`} {...shapeProps({ ...p.style, fill: null }, zoom)} />
                    )}
                    <PlotMarks plot={p} pts={[{ x: x + cmToPx(0.3, zoom), y }]} zoom={zoom} />
                  </>
                )
            }))}
        />
      )}
    </g>
  )
}

/** Colores de una cara cuyo color medio está en `t` del mapa. */
function cellColors(p: Plot3, el: Axis3DElement, t: number): { fill: string; stroke: string } {
  if (p.look === 'mesh') return { fill: 'none', stroke: p.style.stroke ?? mapColor(el.colormap, t) }
  if (p.style.fill !== null) return { fill: p.style.fill, stroke: p.style.stroke ?? p.style.fill }
  const fill = mapColor(el.colormap, t)
  return { fill, stroke: p.shader === 'faceted' ? mapColor(el.colormap, t, 0.8) : fill }
}

/** Superficie o malla: sus caras de atrás adelante. */
function SurfaceView({
  plot,
  el,
  viewport,
  meta
}: {
  plot: Plot3
  el: Axis3DElement
  viewport: Viewport
  meta: [number, number] | null
}) {
  const s = surfaceOf(plot, el)
  const { zoom } = viewport
  /** Caras en cm: no dependen del zoom ni de dónde esté la vista del lienzo. */
  const cells = useMemo(() => {
    const l = limits3(el)
    if (!s || !l || !meta) return []
    const cm = toCm3(el, l)
    const shade = (z: number): number => (meta[1] > meta[0] ? (z - meta[0]) / (meta[1] - meta[0]) : 0)
    const smooth = plot.look === 'surf' && plot.shader === 'interp' && plot.style.fill === null
    // El color degradado se imita partiendo cada cara en trozos de un solo color.
    const k = smooth ? Math.max(1, Math.ceil(60 / s.xs.length)) : 1
    return cellsOf(s, el).flatMap(({ pts }) => {
      const flat = pts.map((q) => cm(q.x, q.y, q.z))
      const t = pts.map((q) => shade(q.z))
      const mix = (q: number[], a: number, b: number): number =>
        (q[0] * (1 - a) + q[1] * a) * (1 - b) + (q[3] * (1 - a) + q[2] * a) * b
      const spot = (a: number, b: number): Point => ({
        x: mix(
          flat.map((p) => p.x),
          a,
          b
        ),
        y: mix(
          flat.map((p) => p.y),
          a,
          b
        )
      })
      const out: { pts: Point[]; fill: string; stroke: string }[] = []
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++) {
          const [a0, a1, b0, b1] = [i / k, (i + 1) / k, j / k, (j + 1) / k]
          out.push({
            pts: k === 1 ? flat : [spot(a0, b0), spot(a1, b0), spot(a1, b1), spot(a0, b1)],
            ...cellColors(plot, el, mix(t, (a0 + a1) / 2, (b0 + b1) / 2))
          })
        }
      return out
    })
  }, [s, el, plot, meta?.[0], meta?.[1]])
  if (cells.length === 0) return null
  const o = toScreen({ x: el.center.x - el.w / 2, y: el.center.y - el.h / 2 }, viewport)
  const edged = plot.look === 'mesh' || plot.style.fill !== null || plot.shader === 'faceted'
  // Sin bordes, un trazo fino del mismo color tapa las rendijas entre caras.
  const { strokeWidth, strokeDasharray } = shapeProps(plot.style, zoom)
  return (
    <g
      strokeWidth={edged ? strokeWidth : 0.6}
      strokeDasharray={edged ? strokeDasharray : undefined}
      strokeLinejoin="round"
      /* Los bordes de unas caras transparentes se notan encima de ellas, como en el PDF. */
      {...(edged
        ? { fillOpacity: plot.style.opacity, strokeOpacity: plot.style.opacity }
        : { opacity: plot.style.opacity })}
    >
      {cells.map((q, i) => (
        <path
          key={i}
          d={`M${q.pts.map((p) => `${(o.x + cmToPx(p.x, zoom)).toFixed(2)} ${(o.y - cmToPx(p.y, zoom)).toFixed(2)}`).join(' L')} Z`}
          fill={q.fill}
          stroke={q.stroke}
        />
      ))}
    </g>
  )
}

function CurveView({ plot, el, viewport }: { plot: Plot3; el: Axis3DElement; viewport: Viewport }) {
  const g = curveOf(plot, el)
  const l = limits3(el)
  if (!g || !l || !plot.line || plot.style.stroke === null) return null
  const cm = toCm3(el, l)
  const o = { x: el.center.x - el.w / 2, y: el.center.y - el.h / 2 }
  const d = g.pieces.map((s) =>
    piecePath(
      s.map((q) => {
        const p = cm(q.x, q.y, q.z)
        return toScreen({ x: o.x + p.x, y: o.y + p.y }, viewport)
      }),
      plot.smooth
    )
  )
  return <path d={d.join(' ')} {...shapeProps({ ...plot.style, fill: null }, viewport.zoom)} strokeLinejoin="round" />
}

/** Marcas de una curva o de unos puntos: solo las de dentro de los ejes, y enteras. */
function Marks3({ plot, el, l, viewport }: { plot: Plot3; el: Axis3DElement; l: Limits3; viewport: Viewport }) {
  const g = plot.mark === 'none' || plot.style.stroke === null ? null : curveOf(plot, el)
  if (!g) return null
  const cm = toCm3(el, l)
  const o = { x: el.center.x - el.w / 2, y: el.center.y - el.h / 2 }
  const inside = (n: number, [a, b]: [number, number]): boolean => n >= a - (b - a) * 1e-6 && n <= b + (b - a) * 1e-6
  const pts = g.pieces
    .flat()
    .filter((q) => DIRS.every((d) => inside(q[d], l[d])))
    .map((q) => {
      const p = cm(q.x, q.y, q.z)
      return toScreen({ x: o.x + p.x, y: o.y + p.y }, viewport)
    })
  return <PlotMarks plot={plot} pts={pts} zoom={viewport.zoom} />
}

/** Alturas de la muestra de pgfplots, por filas de y = 2 a y = 0. */
const PATCH = [
  [0.7, 0.5, 0.43],
  [0.68, 0.4, 0.25],
  [0.6, 0.35, 0.21]
]

/** Muestra de una superficie en la leyenda: cuatro caras inclinadas. */
function Patch({ plot, el, x, y, zoom }: { plot: Plot3; el: Axis3DElement; x: number; y: number; zoom: number }) {
  const z = (i: number, j: number): number => PATCH[2 - j][i]
  const at = (i: number, j: number): string => {
    const px = 0.4 * (i * 0.44237 + j * 0.30942)
    const py = 0.4 * (-i * 0.07439 + j * 0.23932 + z(i, j) * 1.5) - 0.28
    return `${x + cmToPx(px, zoom)} ${y - cmToPx(py, zoom)}`
  }
  const cells = [1, 0].flatMap((j) => [0, 1].map((i) => [i, j]))
  return (
    <g strokeWidth={shapeProps(plot.style, zoom).strokeWidth} strokeLinejoin="round" opacity={plot.style.opacity}>
      {cells.map(([i, j]) => {
        const mean = (z(i, j) + z(i + 1, j) + z(i, j + 1) + z(i + 1, j + 1)) / 4
        return (
          <path
            key={`${i}${j}`}
            d={`M${at(i, j)} L${at(i + 1, j)} L${at(i + 1, j + 1)} L${at(i, j + 1)} Z`}
            {...cellColors(plot, el, (mean - 0.21) / 0.49)}
          />
        )
      })}
    </g>
  )
}

/** Escala de colores a la derecha de los ejes. */
function ColorBar({
  el,
  meta,
  x,
  top,
  h,
  zoom,
  sep,
  text
}: {
  el: Axis3DElement
  meta: [number, number]
  x: number
  top: number
  h: number
  zoom: number
  sep: number
  text: (key: string, x: number, y: number, s: string, anchor?: TextAnchor) => ReactNode
}) {
  // Sin diferencia de alturas, pgfplots abre un poco el intervalo.
  const [lo, hi] = meta[1] > meta[0] ? meta : [meta[0] - 1, meta[0] + 1]
  const { ticks, exp } = tickSet('', lo, hi, el.h)
  const w = cmToPx(BAR_CM, zoom)
  const tick = cmToPx(TICK_CM, zoom)
  const y = (v: number): number => top + h - ((v - lo) / (hi - lo)) * h
  const { stops } = COLORMAPS[el.colormap]
  const last = stops[stops.length - 1][0]
  const id = `bar-${el.id}`
  const pt = ptToPx(1, zoom)
  return (
    <g>
      <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
        {stops.map((s) => (
          <stop key={s[0]} offset={s[0] / last} stopColor={mapColor(el.colormap, s[0] / last)} />
        ))}
      </linearGradient>
      <rect x={x} y={top} width={w} height={h} fill={`url(#${id})`} />
      <path
        d={ticks.map((t) => `M${x} ${y(t.v)} h${tick} M${x + w} ${y(t.v)} h${-tick}`).join(' ')}
        stroke="#808080"
        strokeWidth={Math.max(0.2 * pt, 0.5)}
      />
      <rect x={x} y={top} width={w} height={h} fill="none" stroke="#000000" strokeWidth={Math.max(0.4 * pt, 0.5)} />
      {ticks.map((t) => text(`c${t.v}`, x + w + sep, y(t.v), t.label, 'west'))}
      {exp !== 0 && text('ce', x + w, top - 0.33 * sep * 3 - 4 * pt, `$\\cdot 10^{${exp}}$`, 'center')}
    </g>
  )
}
