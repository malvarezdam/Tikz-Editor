// Tipos del documento. Unidades: centímetros, eje y hacia arriba (como TikZ).

export type Id = string

export interface Point {
  x: number
  y: number
}

export type Dash = 'solid' | 'dashed' | 'dotted' | 'dashdot'

export type ArrowTip = 'none' | 'stealth' | 'latex' | 'to' | 'bar' | 'circle'

export interface Style {
  /** Color de trazo `#rrggbb`, o null = sin trazo */
  stroke: string | null
  /** Color de relleno `#rrggbb`, o null = sin relleno */
  fill: string | null
  /** Grosor en pt (TikZ por defecto 0.4) */
  lineWidth: number
  dash: Dash
  /** 0..1 */
  opacity: number
  /** Color del texto `#rrggbb` (en TikZ, opción `text=`) */
  textColor: string
  arrowStart: ArrowTip
  arrowEnd: ArrowTip
}

export type FontSize =
  'tiny' | 'scriptsize' | 'footnotesize' | 'small' | 'normalsize' | 'large' | 'Large' | 'LARGE' | 'huge'

export type TextAnchor =
  'center' | 'north' | 'south' | 'east' | 'west' | 'north east' | 'north west' | 'south east' | 'south west'

export interface BaseElement {
  id: Id
  style: Style
  /** Nombre del nodo en TikZ, p. ej. "n1". Opcional. */
  name?: string
  /** Id de grupo; los elementos con el mismo valor se seleccionan juntos. */
  group?: string
  locked?: boolean
  hidden?: boolean
  /** Rotación en grados, sentido antihorario. */
  rotate?: number
}

export interface RectElement extends BaseElement {
  type: 'rect'
  center: Point
  /** Ancho y alto en cm, siempre > 0 */
  w: number
  h: number
  /** Radio de esquinas redondeadas en cm (0 = esquinas rectas) */
  radius: number
  /** Texto interior (puede contener LaTeX entre $...$). '' = sin texto. */
  text: string
  fontSize: FontSize
}

export interface EllipseElement extends BaseElement {
  type: 'ellipse'
  center: Point
  /** Semiejes en cm, siempre > 0 */
  rx: number
  ry: number
  text: string
  fontSize: FontSize
}

export interface TextElement extends BaseElement {
  type: 'text'
  pos: Point
  text: string
  fontSize: FontSize
  /** Qué punto del texto queda en `pos` (anchor de TikZ). */
  anchor: TextAnchor
}

/** Recorrido de un conector. hv: primero horizontal y luego vertical (`-|`); vh: al revés (`|-`). */
export type ConnectorRoute = 'straight' | 'hv' | 'vh' | 'bend left' | 'bend right'

/** Polilínea (abierta) o polígono (cerrado): tramos rectos entre `points` (siempre ≥ 2). */
export interface LineElement extends BaseElement {
  type: 'line'
  points: Point[]
  closed: boolean
  /** Etiqueta sobre el primer tramo (fórmulas entre $...$). '' = sin etiqueta. */
  text: string
  fontSize: FontSize
}

/** Curva de Bézier cúbica de `from` a `to` con puntos de control `c1` y `c2`. */
export interface CurveElement extends BaseElement {
  type: 'curve'
  from: Point
  c1: Point
  c2: Point
  to: Point
  /** Etiqueta en el punto medio de la curva. */
  text: string
  fontSize: FontSize
}

/** Línea o flecha entre dos elementos (rect, elipse o texto), por id. Se mueve con ellos. */
export interface ConnectorElement extends BaseElement {
  type: 'connector'
  from: Id
  to: Id
  /** Terminal de cada extremo que sea un símbolo. */
  fromPin?: string
  toPin?: string
  route: ConnectorRoute
  /** Etiqueta en el punto medio del recorrido. */
  text: string
  fontSize: FontSize
}

/**
 * Arco de circunferencia de `start` a `end` grados (0° = derecha; antihorario si end > start).
 * `sector`: se cierra pasando por el centro (porción de tarta).
 */
export interface ArcElement extends BaseElement {
  type: 'arc'
  center: Point
  /** Radio en cm, siempre > 0 */
  r: number
  start: number
  end: number
  sector: boolean
}

/** Punto marcado (círculo relleno de radio `size` pt), con etiqueta opcional arriba a la derecha. */
export interface DotElement extends BaseElement {
  type: 'dot'
  pos: Point
  /** Radio en pt (TikZ: `circle (1.5pt)`) */
  size: number
  text: string
  fontSize: FontSize
}

/** Rejilla de TikZ (`grid`): líneas en los múltiplos de `step` dentro de la caja centro/w/h. */
export interface GridElement extends BaseElement {
  type: 'grid'
  center: Point
  w: number
  h: number
  /** Separación entre líneas en cm, siempre > 0 */
  step: number
}

/**
 * Gráfica de y = f(x) (`mode` 'y', usa exprY con la variable x) o de una curva paramétrica (`mode` 'param', exprX y
 * exprY con la variable t). `pos` es dónde cae el (0,0) de la función. Expresiones en radianes.
 */
export interface FuncElement extends BaseElement {
  type: 'func'
  pos: Point
  mode: 'y' | 'param'
  exprX: string
  exprY: string
  /** Dominio de la variable: números o constantes como "2*pi". */
  min: string
  max: string
  /** Puntos calculados en cada tramo (TikZ: `samples`), 2 a 500 */
  samples: number
  smooth: boolean
  /** cm por unidad en cada eje, siempre > 0 */
  scaleX: number
  scaleY: number
  /** No se dibuja por debajo de yMin ni por encima de yMax (en unidades de la función). '' = sin corte. */
  yMin: string
  yMax: string
  /** Etiqueta al final de la curva. */
  text: string
  fontSize: FontSize
}

export type PlotMark =
  'none' | '*' | 'o' | 'square*' | 'square' | 'triangle*' | 'triangle' | 'diamond*' | 'diamond' | 'x' | '+'

/**
 * Un gráfico dentro de unos ejes: función y(x), curva paramétrica, tabla de datos o relleno entre dos gráficos.
 * `style.fill`: color de las barras, o del área entre la curva y el eje.
 */
export interface Plot {
  id: Id
  kind: 'y' | 'param' | 'data' | 'between'
  /** Expresiones de 'y' (exprY, variable x) y de 'param' (exprX y exprY, variable t), en radianes. */
  exprX: string
  exprY: string
  /** Dominio de la variable. En 'y', '' = el límite de los ejes. En 'between', '' = todo. */
  min: string
  max: string
  samples: number
  smooth: boolean
  /** Datos de 'data', en unidades de los ejes (en polares: ángulo en grados y radio). */
  points: Point[]
  /** Une los puntos con una línea. Si es false, solo se ven las marcas. */
  line: boolean
  /** Solo 'data': se dibuja con barras. */
  bar: boolean
  /** Solo 'between': los dos gráficos (ids). `b` = '' es el eje horizontal. */
  a: Id
  b: Id
  mark: PlotMark
  /** Texto de la leyenda. '' = no aparece en ella. */
  legend: string
  style: Style
}

export type LegendPos = 'north east' | 'north west' | 'south east' | 'south west' | 'outer north east'

/** Ejes de pgfplots con sus gráficos. La caja centro/w/h es el rectángulo de los ejes, sin marcas ni etiquetas. */
export interface AxisElement extends BaseElement {
  type: 'axis'
  center: Point
  w: number
  h: number
  /** Líneas de los ejes: caja completa, izquierda y abajo, o cruzados en el (0,0). */
  lines: 'box' | 'left' | 'middle'
  /** Límites: números o constantes como "2*pi". */
  xMin: string
  xMax: string
  yMin: string
  yMax: string
  title: string
  xLabel: string
  yLabel: string
  /** Marcas: '' = automáticas, 'no' = ninguna, o una lista "0, pi/2, pi". */
  xTicks: string
  yTicks: string
  /** Nombres de las marcas, separados por comas: van en 1, 2, 3… o en las de xTicks. '' = números. */
  xNames: string
  yNames: string
  /** Escalas logarítmicas. */
  xLog: boolean
  yLog: boolean
  /** Ejes polares: círculo de radio yMax inscrito en la caja; x es el ángulo. */
  polar: boolean
  /** Barras verticales ('y') u horizontales ('x'); apiladas o una al lado de otra; ancho en cm (0 = automático). */
  barDir: 'y' | 'x'
  barStack: boolean
  barWidth: number
  grid: boolean
  legendPos: LegendPos
  fontSize: FontSize
  plots: Plot[]
}

export interface Point3 {
  x: number
  y: number
  z: number
}

/** Un gráfico en 3D: superficie z = f(x, y), curva paramétrica de variable t, o puntos. */
export interface Plot3 {
  id: Id
  kind: 'surf' | 'curve' | 'data'
  /** 'surf' usa exprZ (variables x e y); 'curve', las tres (variable t). En radianes. */
  exprX: string
  exprY: string
  exprZ: string
  /** Dominio de x (o de t) y de y. En una superficie, '' = el límite de los ejes. */
  min: string
  max: string
  yMin: string
  yMax: string
  /** Puntos de la curva, o puntos por lado de la superficie. */
  samples: number
  /** Superficie con caras, o solo la malla de líneas. */
  look: 'surf' | 'mesh'
  /** Caras con sus bordes, sin bordes, o con el color degradado. Solo con mapa de colores. */
  shader: 'faceted' | 'flat' | 'interp'
  smooth: boolean
  points: Point3[]
  /** Une los puntos con una línea. */
  line: boolean
  mark: PlotMark
  legend: string
  /**
   * Curvas y puntos: `stroke`. Superficies: `fill` null = mapa de colores; si no, caras de ese color con bordes `stroke`.
   * Mallas: `stroke` null = mapa de colores.
   */
  style: Style
}

export type ColorMap = 'hot' | 'viridis' | 'jet' | 'cool' | 'bluered' | 'greenyellow' | 'redyellow' | 'blackwhite'

/** Ejes 3D de pgfplots. La caja centro/w/h es la que ocupa el cubo de los ejes ya proyectado. */
export interface Axis3DElement extends BaseElement {
  type: 'axis3d'
  center: Point
  w: number
  h: number
  /** Punto de vista en grados: giro alrededor del eje z y altura (-90 a 90). */
  az: number
  el: number
  /** Cubo, ejes cruzados en el origen, o sin ejes. */
  lines: 'box' | 'middle' | 'none'
  xMin: string
  xMax: string
  yMin: string
  yMax: string
  zMin: string
  zMax: string
  title: string
  xLabel: string
  yLabel: string
  zLabel: string
  xTicks: string
  yTicks: string
  zTicks: string
  grid: boolean
  colormap: ColorMap
  /** Escala de colores a la derecha. */
  colorbar: boolean
  legendPos: LegendPos
  fontSize: FontSize
  plots: Plot3[]
}

/** Imagen (PNG, JPG o SVG) guardada dentro del dibujo. En TikZ, un nodo con `\includegraphics`. */
export interface ImageElement extends BaseElement {
  type: 'image'
  center: Point
  w: number
  h: number
  /** Mantiene la proporción: al exportar solo se escribe el ancho. */
  keep: boolean
  /** Ancho entre alto de la imagen original. 0 = no se conoce (falta la imagen). */
  ratio: number
  /** Nombre del archivo en `\includegraphics`. */
  file: string
  /** `data:image/…;base64,…`. '' = falta: viene de un código importado. */
  data: string
}

/** Lado de la etiqueta de un símbolo, antes de girarlo; 'c' = en el centro. */
export type LabelSide = 'n' | 's' | 'e' | 'w' | 'c'

/** Símbolo de la biblioteca (componente eléctrico, puerta lógica, máquina…). En TikZ, un `\\pic`. */
export interface SymbolElement extends BaseElement {
  type: 'symbol'
  /** Id en `symbols/library.ts`. */
  symbol: string
  center: Point
  w: number
  h: number
  /** Reflejado de izquierda a derecha, antes de girar. */
  flip: boolean
  text: string
  side: LabelSide
  fontSize: FontSize
}

/** Código TikZ que la aplicación no sabe convertir en figuras: se conserva y se exporta tal cual. */
export interface RawElement extends BaseElement {
  type: 'raw'
  /** Centro del rótulo que lo representa en el lienzo (el código no se dibuja). */
  pos: Point
  /** Cuánto se ha movido respecto del código original, en cm. */
  shift: Point
  /** Órdenes completas, listas para ir dentro de un tikzpicture. */
  code: string
  /** Texto corto del rótulo. */
  label: string
  /** Por qué no se ha convertido. */
  reason: string
  /** Librerías de TikZ del código original. */
  libs: string[]
}

export type Element =
  | RectElement
  | EllipseElement
  | TextElement
  | LineElement
  | CurveElement
  | ConnectorElement
  | ArcElement
  | DotElement
  | GridElement
  | FuncElement
  | AxisElement
  | Axis3DElement
  | ImageElement
  | SymbolElement
  | RawElement

export type ElementType = Element['type']

export interface DocSettings {
  /** Paso de la rejilla de imán en cm */
  gridStep: number
  snap: boolean
  /** Se ve la rejilla del lienzo */
  showGrid: boolean
  /** Decimales máximos al exportar */
  decimals: number
  /** El código TikZ sale con todas las medidas multiplicadas por esto; letras y grosores no cambian */
  scale: number
  /** El código empieza con los paquetes que necesita, en comentarios */
  header: boolean
}

export interface Doc {
  version: 1
  /** El orden del array es el orden Z: el último se dibuja encima. */
  elements: Element[]
  settings: DocSettings
}
