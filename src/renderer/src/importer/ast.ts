// Árbol del código TikZ importado. Los números y expresiones quedan como texto (ver pgfmath.ts para evaluarlos).

/** `clave=valor`, o solo `clave` (value null). El valor va sin sus llaves exteriores. */
export interface Opt {
  key: string
  value: string | null
}

/** `rel`: '+' = relativa al último punto; '++' = relativa y pasa a ser el último punto. */
export type Coord = { rel: '' | '+' | '++'; opts: Opt[] } & CoordBody

export type CoordBody =
  | { kind: 'xy'; x: string; y: string }
  | { kind: 'polar'; angle: string; radius: string }
  /** Nodo o coordenada con nombre: `(a)`, `(a.north east)`, `(a.30)`. */
  | { kind: 'name'; name: string; anchor: string | null }
  /** `(a |- b)`: la x de `x` con la y de `y`. */
  | { kind: 'perp'; x: CoordBody; y: CoordBody }
  /** Librería calc: `($(a)!0.5!(b)$)`. `src` = lo que va entre los dólares. */
  | { kind: 'calc'; src: string }
  /** Otro sistema de coordenadas: `(axis cs:1,2)`. */
  | { kind: 'cs'; system: string; src: string }

export interface NodeSpec {
  opts: Opt[]
  name: string | null
  at: Coord | null
  /** Contenido LaTeX. En un `coordinate`, null. */
  text: string | null
}

export type PlotData = { kind: 'expr'; x: string; y: string } | { kind: 'coords'; pts: Coord[] }

/** Operación de un camino. `nodes` = nodos escritos dentro del tramo (`-- node {a} (1,1)`). */
export type PathOp =
  | { op: 'move'; to: Coord }
  | { op: 'line'; how: '--' | '-|' | '|-'; to: Coord; nodes: NodeSpec[] }
  | { op: 'curve'; c1: Coord; c2: Coord | null; to: Coord; nodes: NodeSpec[] }
  | { op: 'rect'; to: Coord; nodes: NodeSpec[] }
  | { op: 'to'; opts: Opt[]; to: Coord; nodes: NodeSpec[] }
  /** `src`: su código, por si no se puede convertir. */
  | { op: 'edge'; opts: Opt[]; to: Coord; nodes: NodeSpec[]; src: string }
  | { op: 'cycle'; how: '--' | '-|' | '|-' | 'to' | '..'; nodes: NodeSpec[] }
  /** Radios null = solo en las opciones (`circle[radius=1]`). */
  | { op: 'circle'; opts: Opt[]; rx: string | null; ry: string | null }
  | { op: 'arc'; opts: Opt[]; start: string | null; end: string | null; rx: string | null; ry: string | null }
  | { op: 'grid'; opts: Opt[]; to: Coord }
  | { op: 'node'; node: NodeSpec }
  /** `\pic`: como un nodo, con el nombre del dibujo en vez de texto. */
  | { op: 'pic'; node: NodeSpec }
  /** `joined` = unido al punto anterior (`-- plot`). */
  | { op: 'plot'; opts: Opt[]; data: PlotData; joined: boolean }
  /** Opciones en medio del camino: `(0,0) [red] -- (1,1)`. */
  | { op: 'opts'; opts: Opt[] }

export type PathCmd =
  'draw' | 'fill' | 'filldraw' | 'path' | 'node' | 'pic' | 'coordinate' | 'shade' | 'shadedraw' | 'clip' | 'pattern'

interface Base {
  /** Código de la orden, sin comentarios y con las macros ya sustituidas. */
  src: string
  /** Línea del código original donde empieza (desde 1). */
  line: number
}

/** Orden de dibujo. En \node y \coordinate, la primera operación es su nodo (con las opciones dentro). */
export interface PathStmt extends Base {
  kind: 'path'
  cmd: PathCmd
  opts: Opt[]
  ops: PathOp[]
}

/** Lo que no se entiende: se conserva tal cual, con el motivo para el usuario. */
export interface RawStmt extends Base {
  kind: 'raw'
  reason: string
}

export type Stmt =
  | PathStmt
  | RawStmt
  /** \tikzset, \tikzstyle o \pgfplotsset */
  | (Base & { kind: 'set'; target: 'tikz' | 'pgfplots'; opts: Opt[] })
  /** \definecolor (model 'HTML', 'rgb'…) o \colorlet (model null, spec = expresión de xcolor) */
  | (Base & { kind: 'color'; name: string; model: string | null; spec: string })
  | (Base & { kind: 'scope'; opts: Opt[]; body: Stmt[] })
  | (Base & { kind: 'axis'; env: string; opts: Opt[]; body: AxisStmt[] })

export type AxisData =
  | { kind: 'expr'; y: string }
  | { kind: 'param'; x: string; y: string; z: string | null }
  | { kind: 'coords'; pts: string[][] }
  /** `fill between[of=A and B]` */
  | { kind: 'fill'; opts: Opt[] }
  /** Tabla escrita en el código: filas de celdas (la primera puede ser la cabecera). */
  | { kind: 'table'; opts: Opt[]; rows: string[][] }

export type AxisStmt =
  | (Base & {
      kind: 'plot'
      /** \addplot3 */
      three: boolean
      /** \addplot+ : suma las opciones al estilo automático */
      plus: boolean
      /** null = sin corchetes: pgfplots le pone color y marcas por turno */
      opts: Opt[] | null
      data: AxisData
      /** Con \closedcycle. */
      closed: boolean
      nodes: NodeSpec[]
    })
  /** \addlegendentry (un texto, del último gráfico) o \legend (todos). */
  | (Base & { kind: 'legend'; all: boolean; texts: string[] })
  | PathStmt
  | RawStmt

export interface Picture {
  opts: Opt[]
  body: Stmt[]
}

export interface TikzFile {
  /** Estilos y colores definidos antes de la figura. */
  preamble: Stmt[]
  pictures: Picture[]
}
