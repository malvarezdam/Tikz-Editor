import type { AxisElement, Plot, TextAnchor } from '@/model/types'
import { axisLimits, axisTicks, hasLegend, logMinor, polarRadius, toAxisCm, type Limits, type Tick } from '@/model/axis'
import { barPlots, plotOrder } from '@/model/plots'
import { FONT_PT } from '@/model/defaults'
import { shapeProps } from '../ElementView'
import { cmToPx, ptToPx, toScreen, type Viewport } from '../viewport'
import LegendBox, { HALF, SEP, widthEm } from './LegendBox'
import { Tip } from './PathView'
import PlotView, { PlotMarks } from './PlotView'
import TextView from './TextView'

// Medidas de pgfplots, en pt salvo las que dicen cm.
/** Largo de una marca (cm). */
const TICK_CM = 0.15
/** Ejes de pgfplots: fondo, rejilla, marcas, líneas, gráficos, etiquetas y leyenda, colocados como en el PDF. */
export default function AxisView({ el, viewport }: { el: AxisElement; viewport: Viewport }) {
  const { zoom } = viewport
  const c = toScreen(el.center, viewport)
  const w = cmToPx(el.w, zoom)
  const h = cmToPx(el.h, zoom)
  const left = c.x - w / 2
  const right = left + w
  const top = c.y - h / 2
  const bottom = top + h
  const l = axisLimits(el)
  const box = { x: left, y: top, width: w, height: h }
  if (!l) return <rect data-id={el.id} {...box} fill="none" stroke="#cf222e" strokeDasharray="4 3" />
  if (el.polar) return <PolarView el={el} viewport={viewport} l={l} />

  const fontPt = FONT_PT[el.fontSize]
  /** em y pt en píxeles */
  const em = ptToPx(fontPt, zoom)
  const pt = ptToPx(1, zoom)
  const cm = toAxisCm(el, l)
  const px = (x: number): number => left + cmToPx(cm(x, l.y0).x, zoom)
  const py = (y: number): number => bottom - cmToPx(cm(l.x0, y).y, zoom)
  const middle = el.lines === 'middle'
  const boxed = el.lines === 'box'
  // Ejes cruzados: en el 0, o en el límite más cercano si el 0 queda fuera.
  const zeroX = Math.min(Math.max(0, l.x0), l.x1)
  const zeroY = Math.min(Math.max(0, l.y0), l.y1)
  const axisY = middle ? py(zeroY) : bottom
  const axisX = middle ? px(zeroX) : left

  const xs = axisTicks(el, l, 'x')
  const ys = axisTicks(el, l, 'y')
  // Con los ejes cruzados, la marca que cae sobre el otro eje no se dibuja.
  const shown = (ticks: Tick[], zero: number, range: number): Tick[] =>
    middle ? ticks.filter((t) => Math.abs(t.v - zero) > range * 1e-5) : ticks
  const xt = shown(xs.ticks, zeroX, l.x1 - l.x0)
  const yt = shown(ys.ticks, zeroY, l.y1 - l.y0)
  const tick = cmToPx(TICK_CM, zoom)
  /** En caja las marcas van hacia dentro; en los demás, centradas en el eje. */
  const out = boxed ? 0 : tick / 2
  /** Con barras una al lado de otra, las marcas de sus posiciones van hacia fuera. */
  const bars = !el.barStack && barPlots(el).length > 0
  const outX = bars && el.barDir === 'y' ? tick : out
  const outY = bars && el.barDir === 'x' ? tick : out
  const seg = (x1: number, y1: number, x2: number, y2: number): string => `M${x1} ${y1} L${x2} ${y2}`
  /** Marcas menores de las escalas logarítmicas: [¿en x?, valor]. */
  const minor: [boolean, number][] = [
    ...(el.xLog && el.xTicks === '' && el.xNames === '' ? logMinor(l.x0, l.x1, el.w) : []).map(
      (v): [boolean, number] => [true, v]
    ),
    ...(el.yLog && el.yTicks === '' && el.yNames === '' ? logMinor(l.y0, l.y1, el.h) : []).map(
      (v): [boolean, number] => [false, v]
    )
  ]
  const tickD = [
    ...xt.map((t) => seg(px(t.v), axisY + outX, px(t.v), axisY + outX - tick)),
    ...yt.map((t) => seg(axisX - outY, py(t.v), axisX - outY + tick, py(t.v))),
    ...(boxed ? xt.map((t) => seg(px(t.v), top - outX, px(t.v), top - outX + tick)) : []),
    ...(boxed ? yt.map((t) => seg(right + outY, py(t.v), right + outY - tick, py(t.v))) : []),
    ...minor.flatMap(([x, v]) => {
      const m = (tick * 2) / 3
      if (x) {
        const y = axisY + (boxed ? outX && m : m / 2)
        const low = seg(px(v), y, px(v), y - m)
        return boxed ? [low, seg(px(v), top - (outX && m), px(v), top - (outX && m) + m)] : [low]
      }
      const h = axisX - (boxed ? outY && m : m / 2)
      const low = seg(h, py(v), h + m, py(v))
      return boxed ? [low, seg(right + (outY && m), py(v), right + (outY && m) - m, py(v))] : [low]
    })
  ]
  const gridD = [
    ...xt.map((t) => seg(px(t.v), top, px(t.v), bottom)),
    ...yt.map((t) => seg(left, py(t.v), right, py(t.v)))
  ]

  const st = el.style
  const line = { ...shapeProps({ ...st, fill: null, opacity: 1 }, zoom), fill: 'none' }
  const tipProps = { kind: 'stealth' as const, lw: st.lineWidth, zoom, color: st.stroke ?? 'none' }
  const text = (key: string, x: number, y: number, s: string, anchor: TextAnchor, sizeZoom = zoom) => (
    <TextView
      key={key}
      x={x}
      y={y}
      text={s}
      fontSize={el.fontSize}
      anchor={anchor}
      color={st.textColor}
      opacity={1}
      zoom={sizeZoom}
    />
  )

  const sep = SEP * em
  const half = HALF * em
  /** Alto del nodo de una etiqueta de marca y ancho de la más larga: detrás van los nombres de los ejes. */
  const xDepth = xt.length > 0 ? outX + 2 * sep + 2 * half : 0
  const yDepth = yt.length > 0 ? outY + 2 * sep + em * Math.max(...yt.map((t) => widthEm(t.label))) : 0
  const yName = { x: left - yDepth - sep - half, y: (top + bottom) / 2 }
  const power = (e: number): string => `$\\cdot 10^{${e}}$`
  const clip = `clip-${el.id}`
  const draw = (p: Plot) => <PlotView key={p.id} plot={p} axis={el} viewport={viewport} clip={clip} />
  const fills = el.plots.filter((p) => p.kind === 'between')
  const curves = el.plots.filter((p) => p.kind !== 'between')

  return (
    <g data-id={el.id} opacity={st.opacity}>
      <clipPath id={clip}>
        <rect {...box} />
      </clipPath>
      {/* Fondo: transparente si no tiene color, para que se pueda pulsar. */}
      <rect {...box} fill={st.fill ?? 'transparent'} />
      {el.grid && <path d={gridD.join(' ')} stroke="#bfbfbf" strokeWidth={Math.max(0.4 * pt, 0.5)} fill="none" />}
      {fills.map(draw)}
      <path d={tickD.join(' ')} stroke="#808080" strokeWidth={Math.max(0.2 * pt, 0.5)} fill="none" />
      {boxed ? (
        <rect {...box} {...line} />
      ) : (
        <>
          <path d={`${seg(left, axisY, right, axisY)} ${seg(axisX, bottom, axisX, top)}`} {...line} />
          {st.stroke !== null && (
            <>
              <Tip tip={{ x: right, y: axisY }} from={{ x: left, y: axisY }} {...tipProps} />
              <Tip tip={{ x: axisX, y: top }} from={{ x: axisX, y: bottom }} {...tipProps} />
            </>
          )}
        </>
      )}
      {curves.map(draw)}
      {curves.map((p) => (
        <PlotView key={`m${p.id}`} plot={p} axis={el} viewport={viewport} clip={clip} marks />
      ))}
      {xt.map((t) => text(`x${t.v}`, px(t.v), axisY + outX + sep + half, t.label, 'center'))}
      {yt.map((t) => text(`y${t.v}`, axisX - outY - sep, py(t.v), t.label, 'east'))}
      {xs.exp !== 0 &&
        text(
          'ex',
          middle ? left + 0.9 * w : right,
          axisY + xDepth + sep + half + 5 * pt,
          power(xs.exp),
          middle ? 'center' : 'east'
        )}
      {ys.exp !== 0 && text('ey', axisX + 2 * pt, top - half - 4 * pt, power(ys.exp), 'west')}
      {el.title !== '' && text('t', c.x, top - 6 * pt - sep - half, el.title, 'center')}
      {el.xLabel !== '' &&
        (middle
          ? text('xl', right - sep, axisY - sep - half, el.xLabel, 'east')
          : text('xl', c.x, bottom + xDepth + sep + half, el.xLabel, 'center'))}
      {el.yLabel !== '' &&
        (middle ? (
          text('yl', axisX + sep, top + sep + half, el.yLabel, 'west')
        ) : (
          <g transform={`rotate(-90 ${yName.x} ${yName.y})`}>{text('yl', yName.x, yName.y, el.yLabel, 'center')}</g>
        ))}
      {hasLegend(el) && <Legend el={el} box={{ left, top, w, h }} em={em} pt={pt} zoom={zoom} text={text} />}
    </g>
  )
}

/** Ejes polares: círculo inscrito en la caja, con los ángulos por fuera y los radios sobre el eje horizontal. */
function PolarView({ el, viewport, l }: { el: AxisElement; viewport: Viewport; l: Limits }) {
  const { zoom } = viewport
  const c = toScreen(el.center, viewport)
  const cmR = polarRadius(el)
  const r = cmToPx(cmR, zoom)
  const em = ptToPx(FONT_PT[el.fontSize], zoom)
  const pt = ptToPx(1, zoom)
  const [sep, half] = [SEP * em, HALF * em]
  const st = el.style
  const line = { ...shapeProps({ ...st, fill: null, opacity: 1 }, zoom), fill: 'none' }
  const at = (deg: number, d: number): { x: number; y: number } => {
    const t = (deg * Math.PI) / 180
    return { x: c.x + d * Math.cos(t), y: c.y - d * Math.sin(t) }
  }
  const angles = axisTicks(el, l, 'x').ticks
  const { ticks: radii, exp } = axisTicks(el, l, 'y')
  const rPx = (v: number): number => (v / l.y1) * r
  const ray = (deg: number, a: number, b: number): string => {
    const [p, q] = [at(deg, a), at(deg, b)]
    return `M${p.x} ${p.y} L${q.x} ${q.y}`
  }
  const tick = cmToPx(TICK_CM, zoom)
  const text = (key: string, x: number, y: number, s: string, anchor: TextAnchor) => (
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
  const clip = `clip-${el.id}`
  const xl = at(45, r + sep + 2.3 * em)
  const box = { left: c.x - r, top: c.y - r, w: 2 * r, h: 2 * r }
  return (
    <g data-id={el.id} opacity={st.opacity}>
      <clipPath id={clip}>
        <circle cx={c.x} cy={c.y} r={r} />
      </clipPath>
      <circle cx={c.x} cy={c.y} r={r} fill={st.fill ?? 'transparent'} />
      {el.grid && (
        <g stroke="#bfbfbf" strokeWidth={Math.max(0.4 * pt, 0.5)} fill="none">
          <path d={angles.map((t) => ray(t.v, 0, r)).join(' ')} />
          {radii
            .filter((t) => t.v > 0)
            .map((t) => (
              <circle key={t.v} cx={c.x} cy={c.y} r={rPx(t.v)} />
            ))}
        </g>
      )}
      <path
        d={angles.map((t) => ray(t.v, r - tick / 2, r + tick / 2)).join(' ')}
        stroke="#808080"
        strokeWidth={Math.max(0.2 * pt, 0.5)}
        fill="none"
      />
      <circle cx={c.x} cy={c.y} r={r} {...line} />
      <path d={`M${c.x} ${c.y} L${c.x + r} ${c.y}`} {...line} />
      {radii.map((t) => text(`r${t.v}`, c.x + rPx(t.v), c.y - sep - half, t.label, 'center'))}
      {el.plots.map((p) => (
        <PlotView key={p.id} plot={p} axis={el} viewport={viewport} clip={clip} />
      ))}
      {el.plots.map((p) => (
        <PlotView key={`m${p.id}`} plot={p} axis={el} viewport={viewport} clip={clip} marks />
      ))}
      {angles.map((t) => {
        const a = (t.v * Math.PI) / 180
        const d = r + sep + Math.abs(Math.cos(a)) * (em * widthEm(t.label)) * 0.5 + Math.abs(Math.sin(a)) * half
        const p = at(t.v, d)
        return text(`a${t.v}`, p.x, p.y, t.label, 'center')
      })}
      {exp !== 0 && text('er', c.x + r + sep + em, c.y - sep - 3 * half, `$\\cdot 10^{${exp}}$`, 'west')}
      {el.title !== '' && text('t', c.x, c.y - r - 6 * pt - sep - half - 0.9 * em, el.title, 'center')}
      {el.xLabel !== '' && (
        <g transform={`rotate(45 ${xl.x} ${xl.y})`}>{text('xl', xl.x, xl.y, el.xLabel, 'center')}</g>
      )}
      {el.yLabel !== '' && text('yl', c.x + r / 2, c.y - 2.1 * em, el.yLabel, 'center')}
      {hasLegend(el) && <Legend el={el} box={box} em={em} pt={pt} zoom={zoom} text={text} />}
    </g>
  )
}

/** Leyenda de unos ejes 2D. */
function Legend({
  el,
  box,
  em,
  pt,
  zoom,
  text
}: {
  el: AxisElement
  box: { left: number; top: number; w: number; h: number }
  em: number
  pt: number
  zoom: number
  text: (key: string, x: number, y: number, s: string, anchor: TextAnchor) => React.ReactNode
}) {
  const rows = plotOrder(el).filter(
    (p) => p.legend.trim() !== '' && (p.kind === 'between' ? p.style.fill : p.style.stroke) !== null
  )
  // Las barras llevan un rótulo más estrecho.
  const onlyBars = !el.polar && rows.every((p) => p.kind === 'data' && p.bar)
  const image = onlyBars ? (el.barStack ? 6 : 9) * pt : cmToPx(0.6, zoom)
  return (
    <LegendBox
      pos={el.legendPos}
      box={box}
      image={image}
      em={em}
      pt={pt}
      corner={el.polar && el.legendPos === 'north east'}
      text={(key, x, y, s) => text(key, x, y, s, 'center')}
      rows={rows.map((p) => ({
        id: p.id,
        legend: p.legend,
        image: (x, y) => (
          <>
            {(p.kind === 'between' || p.bar) && <Swatch plot={p} el={el} x={x} y={y} w={image} pt={pt} zoom={zoom} />}
            {p.line && p.kind !== 'between' && !p.bar && (
              <path d={`M${x} ${y} L${x + image} ${y}`} {...shapeProps({ ...p.style, fill: null }, zoom)} />
            )}
            {p.kind !== 'between' && !p.bar && <PlotMarks plot={p} pts={[{ x: x + image / 2, y }]} zoom={zoom} />}
          </>
        )
      }))}
    />
  )
}

/** Muestra de la leyenda de un relleno o de unas barras. */
function Swatch({
  plot,
  el,
  x,
  y,
  w,
  pt,
  zoom
}: {
  plot: Plot
  el: AxisElement
  x: number
  y: number
  w: number
  pt: number
  zoom: number
}) {
  const s = shapeProps(plot.style, zoom)
  if (plot.kind === 'between')
    return (
      <rect
        x={x}
        y={y - 2.85 * pt}
        width={w}
        height={5.7 * pt}
        {...s}
        stroke="#000000"
        strokeWidth={Math.max(0.4 * pt, 0.5)}
      />
    )
  if (el.barStack) return <rect x={x} y={y - 3 * pt} width={6 * pt} height={6 * pt} {...s} />
  const up = el.barDir === 'y'
  return (
    <g {...s}>
      <rect x={x} y={y - 4 * pt} width={(up ? 3 : 6) * pt} height={(up ? 8 : 3) * pt} />
      <rect x={up ? x + 6 * pt : x} y={up ? y - 2 * pt : y + pt} width={(up ? 3 : 8) * pt} height={(up ? 6 : 3) * pt} />
    </g>
  )
}
