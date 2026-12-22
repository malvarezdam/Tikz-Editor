import type { ConnectorElement, Doc, Id, SymbolElement } from '@/model/types'
import { ColorNamer } from './color'
import { elementCode, renderCode, type ElementCode } from './nodes'
import { pathCode } from './paths'
import { shapeCode } from './shapes'
import { pinName } from '@/symbols/symbol'
import { scaled } from '@/model/scale'
import { imageFiles } from '@/model/images'
import { rawCode } from './raw'
import { funcCode } from './funcs'
import { axisCode } from './pgfplots'
import { axis3dCode } from './pgfplots3d'
import { picDef, symbolCode } from './symbols'
import { sharedStyles } from './styles'

/**
 * Nombre TikZ de cada elemento al que llega algún conector visible con sus dos extremos visibles: su `name` o,
 * si no tiene, n1, n2… (sin repetir ningún nombre ya usado en el documento). Recorre los elementos en orden.
 */
export function nodeNames(doc: Doc): Map<Id, string> {
  const byId = new Map(doc.elements.map((e) => [e.id, e]))
  const linked = new Set<Id>()
  for (const el of doc.elements) {
    if (el.type !== 'connector' || el.hidden || el.from === el.to) continue
    const a = byId.get(el.from)
    const b = byId.get(el.to)
    if (!a || !b || a.hidden || b.hidden) continue
    linked.add(el.from)
    linked.add(el.to)
  }
  const used = new Set(doc.elements.map((e) => e.name).filter((n): n is string => !!n))
  const out = new Map<Id, string>()
  let k = 1
  for (const el of doc.elements) {
    if (!linked.has(el.id) || el.type === 'connector') continue
    let n = el.name
    if (!n) {
      while (used.has(`n${k}`)) k++
      n = `n${k}`
      used.add(n)
    }
    out.set(el.id, n)
  }
  return out
}

/** El conector con el terminal escrito en cada extremo que sea un símbolo. */
function withPins(el: ConnectorElement, doc: Doc): ConnectorElement {
  const pin = (id: Id, p?: string): string | undefined => {
    const s = doc.elements.find((e) => e.id === id)
    return s?.type === 'symbol' ? pinName(s, p) : undefined
  }
  return { ...el, fromPin: pin(el.from, el.fromPin), toPin: pin(el.to, el.toPin) }
}

/**
 * Código TikZ completo del documento, listo para pegar en LaTeX. Siempre el mismo texto para el mismo documento.
 * Los conectores van al final (TikZ exige definir un nodo antes de nombrarlo) y solo si sus dos extremos se
 * exportaron; esos extremos salen como `\node` con nombre.
 *
 * Forma:
 *   % \usepackage{tikz}
 *   % \usepackage{pgfplots}                   ← con su \pgfplotsset, solo si hay ejes
 *   % \usetikzlibrary{shapes.geometric}        ← solo si alguna figura la usa (librerías ordenadas)
 *   \definecolor{c1}{HTML}{123456}            ← colores sin nombre xcolor, en orden de aparición
 *   \begin{tikzpicture}[                      ← sin corchetes si no hay estilos compartidos
 *     s1/.style={draw, fill=blue!20},
 *     s2/.style={...}
 *   ]
 *     \draw (0,0) rectangle (2,1);            ← un elemento por línea, en orden Z, sangría de 2 espacios
 *   \end{tikzpicture}
 */
export function exportTikz(doc: Doc): string {
  const { scale, header } = doc.settings
  if (scale !== 1) doc = { ...doc, elements: doc.elements.map((el) => scaled(el, scale)) }
  const decimals = doc.settings.decimals
  const colors = new ColorNamer()
  const nn = nodeNames(doc)
  const files = imageFiles(doc.elements)
  const exported = new Set<Id>()
  const codes: ElementCode[] = []
  const connectors: ConnectorElement[] = []
  for (const el of doc.elements) {
    let c: ElementCode | null
    if (el.type === 'connector') {
      connectors.push(el)
      continue
    } else if (el.type === 'line' || el.type === 'curve') {
      c = pathCode(el, nn, colors, decimals)
    } else if (el.type === 'arc' || el.type === 'dot' || el.type === 'grid') {
      c = shapeCode(el, colors, decimals)
    } else if (el.type === 'func') {
      c = funcCode(el, colors, decimals)
    } else if (el.type === 'symbol') {
      c = symbolCode(el, nn.get(el.id) ?? el.name, colors, decimals)
    } else if (el.type === 'raw') {
      c = rawCode(el, decimals, scale)
    } else if (el.type === 'axis3d') {
      c = axis3dCode(el, colors, decimals)
    } else if (el.type === 'axis') {
      c = axisCode(el, colors, decimals)
    } else {
      const name = nn.get(el.id) ?? el.name
      const named = el.type === 'image' ? { ...el, file: files.get(el.id) ?? el.file } : el
      c = elementCode(name ? { ...named, name } : named, colors, decimals)
    }
    if (c) {
      codes.push(c)
      exported.add(el.id)
    }
  }
  for (const el of connectors) {
    if (!exported.has(el.from) || !exported.has(el.to)) continue
    const c = pathCode(withPins(el, doc), nn, colors, decimals)
    if (c) codes.push(c)
  }
  const { defs, names } = sharedStyles(codes)
  // Cada símbolo se define una vez; con sus terminales, si hay algo enganchado a ellos.
  const symbols = doc.elements.filter((e): e is SymbolElement => e.type === 'symbol' && exported.has(e.id))
  const usesPins = (e: SymbolElement): boolean => {
    const name = nn.get(e.id) ?? e.name
    return !!name && codes.some((c) => c.body.includes(`(${name}-`))
  }
  for (const id of new Set(symbols.map((e) => e.symbol)))
    defs.push(
      picDef(
        id,
        symbols.some((e) => e.symbol === id && usesPins(e))
      )
    )
  const uses = new Set(codes.flatMap((c) => c.libs))
  // Un paquete, no una librería: solo si queda algún bloque sin convertir de un circuito.
  const circuitikz = uses.delete('circuitikz')
  const libs = [...uses].sort()

  let out = ['% \\usepackage{tikz}']
  if (circuitikz) out.push('% \\usepackage[siunitx]{circuitikz}')
  if (codes.some((c) => c.pgfplots)) out.push('% \\usepackage{pgfplots}', '% \\pgfplotsset{compat=1.18}')
  const pgfLibs = [...new Set(codes.flatMap((c) => c.pgfplots ?? []))].sort()
  if (pgfLibs.length > 0) out.push(`% \\usepgfplotslibrary{${pgfLibs.join(',')}}`)
  if (libs.length > 0) out.push(`% \\usetikzlibrary{${libs.join(',')}}`)
  if (!header) out = []
  out.push(...colors.definitions())
  if (defs.length === 0) {
    out.push('\\begin{tikzpicture}')
  } else {
    out.push('\\begin{tikzpicture}[')
    defs.forEach((d, i) => out.push(`  ${d}${i < defs.length - 1 ? ',' : ''}`))
    out.push(']')
  }
  codes.forEach((c, i) => out.push(`  ${renderCode(c, names[i]).replaceAll('\n', '\n  ')}`))
  out.push('\\end{tikzpicture}')
  return out.join('\n') + '\n'
}
