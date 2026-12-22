// Formato de los dibujos guardados (.tikzdoc): JSON con el documento. Al leer se comprueba todo: un archivo dañado o de
// otra versión nunca deja la aplicación con datos que no sepa dibujar.
import type { Axis3DElement, Doc, DocSettings, Element, ElementType, Plot, Plot3 } from '@/model/types'
import { COLORMAPS } from '@/model/colormap'
import { fitHeight, isFileName, isImageData } from '@/model/images'
import { SYMBOLS } from '@/symbols/library'
import { MAX_SURF } from '@/math/sample3d'
import {
  DEFAULT_SETTINGS,
  FONT_PT,
  makeArc,
  makeAxis,
  makeAxis3D,
  makeConnector,
  makeCurve,
  makeDot,
  makeEllipse,
  makeFunc,
  makeGrid,
  makeImage,
  makeLine,
  makePlot,
  makePlot3,
  makeRaw,
  makeSymbol,
  makeRect,
  makeText,
  newId
} from '@/model/defaults'
import { tr } from '../../../shared/i18n'

export const FILE_VERSION = 1
const APP = 'tikz-editor'

export function serializeDoc(doc: Doc): string {
  return JSON.stringify({ app: APP, version: FILE_VERSION, settings: doc.settings, elements: doc.elements }, null, 1)
}

export type ParseResult =
  /** `skipped` = elementos que no se han podido leer. */
  { ok: true; doc: Doc; skipped: number } | { ok: false; error: string }

type Json = Record<string, unknown>

function isObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const O = { x: 0, y: 0 }

/** Un elemento de cada tipo con sus valores por defecto: dice qué campos hay y de qué clase son. */
const TEMPLATES: Record<ElementType, Element> = {
  rect: makeRect(O, 1, 1),
  ellipse: makeEllipse(O, 1, 1),
  text: makeText(O, ''),
  line: makeLine([O, O]),
  curve: makeCurve(O, O),
  connector: makeConnector('', ''),
  arc: makeArc(O, 1),
  dot: makeDot(O),
  grid: makeGrid(O, 1, 1),
  func: makeFunc(O),
  axis: makeAxis(O, 1, 1),
  axis3d: makeAxis3D(O, 1, 1),
  image: makeImage(O, 1, 0, 'imagen', ''),
  symbol: makeSymbol(O, 'resistencia'),
  raw: makeRaw(O, '', '', '')
}
const PLOT = makePlot('data', 0)
const PLOT3 = makePlot3('data', 0)

const TIPS = ['none', 'stealth', 'latex', 'to', 'bar', 'circle']
/** Campos de texto que solo admiten unos valores. */
const ENUMS: Record<string, readonly string[]> = {
  dash: ['solid', 'dashed', 'dotted', 'dashdot'],
  arrowStart: TIPS,
  arrowEnd: TIPS,
  fontSize: Object.keys(FONT_PT),
  anchor: ['center', 'north', 'south', 'east', 'west', 'north east', 'north west', 'south east', 'south west'],
  side: ['n', 's', 'e', 'w', 'c'],
  route: ['straight', 'hv', 'vh', 'bend left', 'bend right'],
  mode: ['y', 'param'],
  kind: ['y', 'param', 'data', 'between'],
  barDir: ['y', 'x'],
  lines: ['box', 'left', 'middle'],
  look: ['surf', 'mesh'],
  shader: ['faceted', 'flat', 'interp'],
  colormap: Object.keys(COLORMAPS),
  legendPos: ['north east', 'north west', 'south east', 'south west', 'outer north east'],
  mark: ['none', '*', 'o', 'square*', 'square', 'triangle*', 'triangle', 'diamond*', 'diamond', 'x', '+']
}
/** Límites de los campos numéricos que los tienen. */
const RANGES: Record<string, [number, number]> = {
  w: [0.01, 1000],
  h: [0.01, 1000],
  rx: [0.005, 1000],
  ry: [0.005, 1000],
  r: [0.01, 1000],
  step: [0.05, 1000],
  size: [0.1, 1000],
  radius: [0, 1000],
  lineWidth: [0.01, 100],
  opacity: [0, 1],
  samples: [2, 500],
  barWidth: [0, 100],
  el: [-90, 90],
  scaleX: [0.01, 100],
  scaleY: [0.01, 100],
  ratio: [0, 1000],
  gridStep: [0.05, 10],
  scale: [0.05, 20],
  decimals: [0, 6]
}
const COLORS = new Set(['stroke', 'fill', 'textColor'])
/** Sin estos campos el elemento no tiene sentido: se descarta en vez de rellenarlos. */
const REQUIRED = ['code', 'center', 'pos', 'points', 'from', 'c1', 'c2', 'to']

function isNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function isPoint(v: unknown): boolean {
  return isObject(v) && isNumber(v.x) && isNumber(v.y)
}

function readPoints(v: unknown): { x: number; y: number }[] {
  if (!Array.isArray(v)) return []
  return v.filter(isPoint).map((p) => ({ x: p.x, y: p.y }))
}

/** `v` si vale para el campo `key`, cuyo valor por defecto es `def`; si no, `def`. */
function field(key: string, def: unknown, v: unknown): unknown {
  if (COLORS.has(key)) {
    if (v === null && key !== 'textColor') return null
    return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def
  }
  if (typeof def === 'number') {
    if (!isNumber(v)) return def
    const [min, max] = RANGES[key] ?? [-1e6, 1e6]
    return Math.min(Math.max(v, min), max)
  }
  if (typeof def === 'boolean') return typeof v === 'boolean' ? v : def
  if (typeof def === 'string') return typeof v === 'string' && (!ENUMS[key] || ENUMS[key].includes(v)) ? v : def
  if (key === 'plots') return Array.isArray(v) ? v.filter(isObject).map((p) => conform<Plot>(PLOT, p)) : []
  if (key === 'points') return readPoints(v)
  if (key === 'libs') return Array.isArray(v) ? v.filter((s) => typeof s === 'string') : []
  return conform(def as object, isObject(v) ? v : {})
}

/** Copia de `template` con los valores de `v` que valgan. Lo que no está en la plantilla se ignora. */
function conform<T extends object>(template: T, v: Json): T {
  const out: Json = {}
  for (const [k, def] of Object.entries(template)) out[k] = field(k, def, v[k])
  return out as T
}

/** Ejes 3D: sus gráficos y puntos tienen tres coordenadas, y `kind` y `lines` otros valores. */
function conform3(template: Axis3DElement, v: Json): Axis3DElement {
  const el = conform({ ...template, plots: [] as Plot3[] }, { ...v, plots: [] })
  el.lines = v.lines === 'middle' || v.lines === 'none' ? v.lines : 'box'
  el.plots = (Array.isArray(v.plots) ? v.plots : []).filter(isObject).map((p) => {
    const plot = conform({ ...PLOT3, points: [] as Plot3['points'] }, { ...p, points: [] })
    plot.kind = p.kind === 'surf' || p.kind === 'curve' ? p.kind : 'data'
    if (plot.kind === 'surf') plot.samples = Math.min(plot.samples, MAX_SURF)
    plot.points = (Array.isArray(p.points) ? p.points : [])
      .filter((q) => isPoint(q) && isNumber(q.z))
      .map((q) => ({ x: q.x, y: q.y, z: q.z }))
    return plot
  })
  return el
}

function readElement(v: unknown): Element | null {
  if (!isObject(v) || typeof v.type !== 'string' || !Object.hasOwn(TEMPLATES, v.type)) return null
  const template = TEMPLATES[v.type as ElementType]
  for (const k of REQUIRED) {
    if (!(k in template)) continue
    const val = v[k]
    let ok: boolean
    if (k === 'points') ok = readPoints(val).length >= 2
    else if (k === 'code' || template.type === 'connector') ok = typeof val === 'string' && val !== ''
    else ok = isPoint(val)
    if (!ok) return null
  }
  const el = template.type === 'axis3d' ? conform3(template, v) : conform(template, v)
  el.type = template.type
  if (el.type === 'symbol' && !SYMBOLS.has(el.symbol)) return null
  if (el.type === 'connector') {
    if (typeof v.fromPin === 'string') el.fromPin = v.fromPin
    if (typeof v.toPin === 'string') el.toPin = v.toPin
  }
  if (el.type === 'image') {
    if (!isImageData(el.data)) Object.assign(el, { data: '', ratio: 0 })
    if (!isFileName(el.file)) el.file = 'imagen'
    fitHeight(el)
  }
  if (typeof v.name === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(v.name)) el.name = v.name
  if (typeof v.group === 'string' && v.group !== '') el.group = v.group
  if (v.locked === true) el.locked = true
  if (v.hidden === true) el.hidden = true
  if (isNumber(v.rotate) && v.rotate !== 0) el.rotate = v.rotate
  return el
}

/** Ajustes con los valores de `v` que valgan; el resto, los de siempre. */
export function readSettings(v: unknown): DocSettings {
  const s = conform(DEFAULT_SETTINGS, isObject(v) ? v : {})
  return { ...s, decimals: Math.round(s.decimals) }
}

/** Lee un archivo .tikzdoc. Nunca lanza: el error viene en español. */
export function parseDoc(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, error: tr('El archivo está dañado o no es un dibujo de TikZ Editor.') }
  }
  if (!isObject(data) || data.app !== APP || !Array.isArray(data.elements) || !isNumber(data.version))
    return { ok: false, error: tr('El archivo no es un dibujo de TikZ Editor.') }
  if (data.version > FILE_VERSION)
    return { ok: false, error: tr('El dibujo se guardó con una versión más nueva de TikZ Editor.') }

  const read = data.elements.map(readElement)
  const names = new Set<string>()
  const ids = new Set<string>()
  let elements = read.filter((e): e is Element => e !== null)
  for (const el of elements) {
    // Ids y nombres, sin repetir.
    if (el.id === '' || ids.has(el.id)) el.id = newId()
    ids.add(el.id)
    if (el.name && names.has(el.name)) delete el.name
    if (el.name) names.add(el.name)
    if (el.type === 'axis3d') el.plots = el.plots.map((p) => ({ ...p, id: newId() }))
    if (el.type === 'axis') {
      const fresh = new Map(el.plots.map((p) => [p.id, newId()]))
      const ref = (id: string): string => fresh.get(id) ?? ''
      el.plots = el.plots
        .filter((p) => p.kind !== 'between' || fresh.has(p.a))
        .map((p) => ({ ...p, id: ref(p.id), a: ref(p.a), b: ref(p.b) }))
    }
  }
  elements = elements.filter((e) => e.type !== 'connector' || (ids.has(e.from) && ids.has(e.to)))
  return {
    ok: true,
    doc: {
      version: 1,
      elements,
      settings: readSettings(data.settings)
    },
    skipped: data.elements.length - elements.length
  }
}
