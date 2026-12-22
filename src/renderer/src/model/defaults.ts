import type {
  ArcElement,
  Axis3DElement,
  AxisElement,
  ConnectorElement,
  CurveElement,
  Doc,
  DocSettings,
  DotElement,
  EllipseElement,
  FontSize,
  FuncElement,
  GridElement,
  Id,
  ImageElement,
  LineElement,
  Plot,
  Plot3,
  Point,
  RawElement,
  RectElement,
  SymbolElement,
  Style,
  TextElement
} from './types'
import { mixWhite } from './palette'

import { SYMBOLS } from '@/symbols/library'

export const DEFAULT_STYLE: Style = {
  stroke: '#000000',
  fill: null,
  lineWidth: 0.4,
  dash: 'solid',
  opacity: 1,
  textColor: '#000000',
  arrowStart: 'none',
  arrowEnd: 'none'
}

export const DEFAULT_SETTINGS: DocSettings = {
  gridStep: 0.25,
  snap: true,
  showGrid: true,
  decimals: 2,
  scale: 1,
  header: true
}

/** Id corto de 8 caracteres. */
export function newId(): Id {
  return crypto.randomUUID().slice(0, 8)
}

export function makeRect(center: Point, w: number, h: number): RectElement {
  return {
    id: newId(),
    type: 'rect',
    center: { x: center.x, y: center.y },
    w: Math.abs(w),
    h: Math.abs(h),
    radius: 0,
    text: '',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE }
  }
}

export function makeEllipse(center: Point, rx: number, ry: number): EllipseElement {
  return {
    id: newId(),
    type: 'ellipse',
    center: { x: center.x, y: center.y },
    rx: Math.abs(rx),
    ry: Math.abs(ry),
    text: '',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE }
  }
}

export function makeText(pos: Point, text: string): TextElement {
  return {
    id: newId(),
    type: 'text',
    pos: { x: pos.x, y: pos.y },
    text,
    fontSize: 'normalsize',
    anchor: 'center',
    style: { ...DEFAULT_STYLE, stroke: null }
  }
}

/** Polilínea (o polígono si `closed`). Copia los puntos. */
export function makeLine(points: Point[], closed = false): LineElement {
  return {
    id: newId(),
    type: 'line',
    points: points.map((p) => ({ x: p.x, y: p.y })),
    closed,
    text: '',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE }
  }
}

/** Redondea a 6 decimales sin devolver -0 (igual que geom.round6; aquí para no importar geom). */
function r6(v: number): number {
  const r = Number(v.toFixed(6))
  return r === 0 ? 0 : r
}

/**
 * Curva de `from` a `to` ya curvada hacia la izquierda del recorrido: controles a 1/3 y 2/3 del segmento,
 * desplazados en perpendicular 1/4 de su longitud.
 */
export function makeCurve(from: Point, to: Point): CurveElement {
  const dx = to.x - from.x
  const dy = to.y - from.y
  // Normal izquierda (-dy, dx), escalada a 1/4: misma longitud que el segmento × 0.25.
  const nx = -dy / 4
  const ny = dx / 4
  return {
    id: newId(),
    type: 'curve',
    from: { x: from.x, y: from.y },
    c1: { x: r6(from.x + dx / 3 + nx), y: r6(from.y + dy / 3 + ny) },
    c2: { x: r6(from.x + (2 * dx) / 3 + nx), y: r6(from.y + (2 * dy) / 3 + ny) },
    to: { x: to.x, y: to.y },
    text: '',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE }
  }
}

/** Conector recto de `from` a `to` con punta de flecha al final (`->` en TikZ). */
export function makeConnector(from: Id, to: Id): ConnectorElement {
  return {
    id: newId(),
    type: 'connector',
    from,
    to,
    route: 'straight',
    text: '',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE, arrowEnd: 'to' }
  }
}

/** Arco de radio `r` (cm) de `start` a `end` grados. */
export function makeArc(center: Point, r: number, start = 0, end = 90): ArcElement {
  return {
    id: newId(),
    type: 'arc',
    center: { x: center.x, y: center.y },
    r: Math.abs(r),
    start,
    end,
    sector: false,
    style: { ...DEFAULT_STYLE }
  }
}

/** Radio por defecto de un punto, en pt. */
export const DOT_SIZE_PT = 1.5

/** Punto negro relleno sin trazo (TikZ: `\fill (x,y) circle (1.5pt);`). */
export function makeDot(pos: Point): DotElement {
  return {
    id: newId(),
    type: 'dot',
    pos: { x: pos.x, y: pos.y },
    size: DOT_SIZE_PT,
    text: '',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE, stroke: null, fill: '#000000' }
  }
}

/** Rejilla de paso 1 cm, gris claro y muy fina (TikZ: `\draw[lightgray, very thin] (a) grid (b);`). */
export function makeGrid(center: Point, w: number, h: number): GridElement {
  return {
    id: newId(),
    type: 'grid',
    center: { x: center.x, y: center.y },
    w: Math.abs(w),
    h: Math.abs(h),
    step: 1,
    style: { ...DEFAULT_STYLE, stroke: '#bfbfbf', lineWidth: 0.2 }
  }
}

/** Función nueva con su origen en `pos`: un periodo de sin(x). */
export function makeFunc(pos: Point): FuncElement {
  return {
    id: newId(),
    type: 'func',
    pos: { x: pos.x, y: pos.y },
    mode: 'y',
    exprX: 't',
    exprY: 'sin(x)',
    min: '-pi',
    max: 'pi',
    samples: 50,
    smooth: true,
    scaleX: 1,
    scaleY: 1,
    yMin: '',
    yMax: '',
    text: '',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE }
  }
}

/** Colores que toman por turno los gráficos nuevos de unos ejes. */
const PLOT_COLORS = ['#0000ff', '#ff0000', '#008080', '#ff8000', '#800080', '#000000']

/** Gráfico nuevo; `index` (cuántos hay ya) elige su color. Los datos empiezan con tres puntos de ejemplo. */
export function makePlot(kind: Plot['kind'], index: number): Plot {
  const data = kind === 'data'
  return {
    id: newId(),
    kind,
    exprX: 'cos(t)',
    exprY: kind === 'param' ? 'sin(t)' : 'sin(x)',
    min: kind === 'param' ? '0' : '',
    max: kind === 'param' ? '2*pi' : '',
    samples: 50,
    smooth: !data,
    points: data
      ? [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
          { x: 2, y: 1.5 }
        ]
      : [],
    line: true,
    bar: false,
    a: '',
    b: '',
    mark: data ? '*' : 'none',
    legend: '',
    style: { ...DEFAULT_STYLE, stroke: PLOT_COLORS[index % PLOT_COLORS.length], lineWidth: 0.8 }
  }
}

/** Barras del color que toca. */
export function makeBars(index: number): Plot {
  const p = makePlot('data', index)
  p.points = [2, 3, 1].map((y, i) => ({ x: i + 1, y }))
  p.style.fill = mixWhite(p.style.stroke!, 20)
  p.style.lineWidth = 0.4
  return { ...p, bar: true, mark: 'none' }
}

/** Relleno entre los gráficos `a` y `b` ('' = el eje horizontal). */
export function makeBetween(a: Id, b: Id, index: number): Plot {
  const p = makePlot('between', index)
  p.style = { ...p.style, stroke: null, fill: mixWhite(PLOT_COLORS[index % PLOT_COLORS.length], 20) }
  return { ...p, a, b }
}

/** Ejes de x en [-5, 5] e y en [-2, 2] con una función de ejemplo. */
export function makeAxis(center: Point, w: number, h: number): AxisElement {
  return {
    id: newId(),
    type: 'axis',
    center: { x: center.x, y: center.y },
    w: Math.abs(w),
    h: Math.abs(h),
    lines: 'box',
    xMin: '-5',
    xMax: '5',
    yMin: '-2',
    yMax: '2',
    title: '',
    xLabel: '$x$',
    yLabel: '$y$',
    xTicks: '',
    yTicks: '',
    xNames: '',
    yNames: '',
    xLog: false,
    yLog: false,
    polar: false,
    barDir: 'y',
    barStack: false,
    barWidth: 0,
    grid: false,
    legendPos: 'north east',
    fontSize: 'normalsize',
    plots: [makePlot('y', 0)],
    style: { ...DEFAULT_STYLE }
  }
}

/** Gráfico 3D nuevo; `index` (cuántos hay ya) elige el color de curvas y puntos. */
export function makePlot3(kind: Plot3['kind'], index: number): Plot3 {
  const surf = kind === 'surf'
  return {
    id: newId(),
    kind,
    exprX: 'cos(t)',
    exprY: 'sin(t)',
    exprZ: surf ? 'sin(x)*cos(y)' : 't/10',
    min: kind === 'curve' ? '0' : '',
    max: kind === 'curve' ? '4*pi' : '',
    yMin: '',
    yMax: '',
    samples: surf ? 25 : 80,
    look: 'surf',
    shader: 'faceted',
    smooth: kind === 'curve',
    points:
      kind === 'data'
        ? [
            { x: 0, y: 0, z: 0 },
            { x: 1, y: 1, z: 0.5 },
            { x: 2, y: 0, z: 1 }
          ]
        : [],
    line: kind === 'curve',
    mark: kind === 'data' ? '*' : 'none',
    legend: '',
    style: {
      ...DEFAULT_STYLE,
      stroke: surf ? null : PLOT_COLORS[index % PLOT_COLORS.length],
      lineWidth: surf ? 0.4 : 0.8
    }
  }
}

/** Ejes 3D vistos como los pone pgfplots, con una superficie de ejemplo. */
export function makeAxis3D(center: Point, w: number, h: number): Axis3DElement {
  return {
    id: newId(),
    type: 'axis3d',
    center: { x: center.x, y: center.y },
    w: Math.abs(w),
    h: Math.abs(h),
    az: 25,
    el: 30,
    lines: 'box',
    xMin: '-3',
    xMax: '3',
    yMin: '-3',
    yMax: '3',
    zMin: '-1',
    zMax: '1',
    title: '',
    xLabel: '$x$',
    yLabel: '$y$',
    zLabel: '$z$',
    xTicks: '',
    yTicks: '',
    zTicks: '',
    grid: false,
    colormap: 'viridis',
    colorbar: false,
    legendPos: 'north east',
    fontSize: 'normalsize',
    plots: [makePlot3('surf', 0)],
    style: { ...DEFAULT_STYLE }
  }
}

/** Imagen de `w` cm de ancho con la proporción `ratio` (0 = no se conoce: un hueco de 4:3). */
export function makeImage(center: Point, w: number, ratio: number, file: string, data: string): ImageElement {
  return {
    id: newId(),
    type: 'image',
    center: { x: center.x, y: center.y },
    w,
    h: Number((w / (ratio || 4 / 3)).toFixed(6)),
    keep: true,
    ratio,
    file,
    data,
    style: { ...DEFAULT_STYLE, stroke: null }
  }
}

/** Símbolo de la biblioteca a su tamaño normal. */
export function makeSymbol(center: Point, symbol: string): SymbolElement {
  const s = SYMBOLS.get(symbol)!
  return {
    id: newId(),
    type: 'symbol',
    symbol,
    center: { x: center.x, y: center.y },
    w: s.w,
    h: s.h,
    flip: false,
    text: '',
    side: 'n',
    fontSize: 'normalsize',
    style: { ...DEFAULT_STYLE }
  }
}

/** Bloque de código TikZ sin convertir. */
export function makeRaw(pos: Point, code: string, label: string, reason: string, libs: string[] = []): RawElement {
  return {
    id: newId(),
    type: 'raw',
    pos: { x: pos.x, y: pos.y },
    shift: { x: 0, y: 0 },
    code,
    label,
    reason,
    libs,
    style: { ...DEFAULT_STYLE }
  }
}

export function emptyDoc(): Doc {
  return {
    version: 1,
    elements: [],
    settings: { ...DEFAULT_SETTINGS }
  }
}

export const FONT_PT: Record<FontSize, number> = {
  tiny: 5,
  scriptsize: 7,
  footnotesize: 8,
  small: 9,
  normalsize: 10,
  large: 12,
  Large: 14.4,
  LARGE: 17.28,
  huge: 20.74
}
