// Exporta el dibujo como un SVG independiente: lo dibuja con los mismos componentes del lienzo y convierte los textos y
// las fórmulas (HTML de KaTeX) en <text> normales con sus fuentes dentro del archivo.
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import type { Doc } from '@/model/types'
import ElementView from '@/canvas/ElementView'
import { PX_PER_CM } from '@/canvas/viewport'
import { axisLimits } from '@/model/axis'
import { limits3 } from '@/model/axis3d'
import { funcPieces } from '@/model/funcgeom'

const NS = 'http://www.w3.org/2000/svg'
/** Se dibuja ampliado para que los grosores finos no se redondeen al mínimo de pantalla. */
const ZOOM = 4
/** Margen alrededor del dibujo, en cm. */
const MARGIN_CM = 0.1

/** Fuentes de KaTeX como `data:`; cada una se carga solo si se usa. */
const FONTS = import.meta.glob<string>('../../../../node_modules/katex/dist/fonts/*.woff2', {
  query: '?inline',
  import: 'default'
})

function fontFile(family: string, bold: boolean, italic: boolean): string {
  return `${family}-${bold ? (italic ? 'BoldItalic' : 'Bold') : italic ? 'Italic' : 'Regular'}.woff2`
}

function firstFamily(css: string): string {
  return css.split(',')[0].trim().replace(/["']/g, '')
}

function n(v: number): string {
  return String(Number(v.toFixed(2)) + 0)
}

function svgEl(name: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(NS, name)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  return el
}

const measure = document.createElement('canvas').getContext('2d')

/** Altura del borde superior de la caja de una fuente sobre su línea base, en px. */
function ascent(style: CSSStyleDeclaration): number {
  if (!measure) return 0
  measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  return measure.measureText('x').fontBoundingBoxAscent
}

/** Convierte el HTML de una etiqueta en formas SVG con origen en la esquina superior izquierda de su caja. */
function labelToSvg(label: HTMLElement, host: HTMLElement): { g: SVGElement; w: number; h: number } {
  const div = label.cloneNode(true) as HTMLElement
  div.style.transform = 'none'
  div.style.position = 'absolute'
  div.style.left = '0'
  div.style.top = '0'
  host.append(div)
  const o = div.getBoundingClientRect()
  const g = svgEl('g', {})
  const rect = (x: number, y: number, w: number, h: number, fill: string): void =>
    void g.append(svgEl('rect', { x: n(x), y: n(y), width: n(w), height: n(h), fill }))

  const walk = (el: Element): void => {
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') return
    if (el instanceof SVGSVGElement) {
      // Raíces, llaves y flechas extensibles: SVG propio de KaTeX, recortado por su contenedor.
      const r = el.getBoundingClientRect()
      const c = (
        el.closest('.hide-tail, .halfarrow-left, .halfarrow-right, .brace-left, .brace-center, .brace-right') ?? el
      ).getBoundingClientRect()
      const x = Math.max(r.left, c.left)
      const box = {
        x: n(x - o.left),
        y: n(r.top - o.top),
        width: n(Math.min(r.right, c.right) - x),
        height: n(r.height)
      }
      const outer = svgEl('svg', { ...box, overflow: 'hidden' })
      const inner = el.cloneNode(true) as SVGElement
      inner.removeAttribute('style')
      for (const [k, v] of Object.entries({ x: n(r.left - x), y: '0', width: n(r.width), height: n(r.height) }))
        inner.setAttribute(k, v)
      inner.setAttribute('fill', style.color)
      outer.append(inner)
      g.append(outer)
      return
    }
    const r = el.getBoundingClientRect()
    const [x, y] = [r.left - o.left, r.top - o.top]
    const border = (side: string): number =>
      style.getPropertyValue(`border-${side}-style`) === 'none'
        ? 0
        : parseFloat(style.getPropertyValue(`border-${side}-width`)) || 0
    const [t, b, l, rt] = [border('top'), border('bottom'), border('left'), border('right')]
    if (t > 0) rect(x, y, r.width, t, style.borderTopColor)
    if (b > 0) rect(x, y + r.height - b, r.width, b, style.borderBottomColor)
    if (l > 0) rect(x, y, l, r.height, style.borderLeftColor)
    if (rt > 0) rect(x + r.width - rt, y, rt, r.height, style.borderRightColor)
    for (const c of el.childNodes) {
      if (c instanceof Element) walk(c)
      else if (c instanceof Text && c.data.replace(/[\s\u200b]/g, '') !== '') {
        const range = document.createRange()
        range.selectNodeContents(c)
        const q = range.getBoundingClientRect()
        const text = svgEl('text', {
          x: n(q.left - o.left),
          y: n(q.top - o.top + ascent(style)),
          'font-family': style.fontFamily,
          'font-size': n(parseFloat(style.fontSize)),
          fill: style.color
        })
        if (style.fontStyle !== 'normal') text.setAttribute('font-style', style.fontStyle)
        if (Number(style.fontWeight) >= 600) text.setAttribute('font-weight', 'bold')
        // Un espacio al principio o al final cuenta en la posición de lo que sigue.
        text.setAttribute('xml:space', 'preserve')
        text.textContent = c.data.replace(/\u200b/g, '').replace(/\s+/g, ' ')
        g.append(text)
      }
    }
  }
  walk(div)
  div.remove()
  return { g, w: o.width, h: o.height }
}

/** Sustituye los `foreignObject` por formas SVG y las alineaciones verticales de texto por coordenadas. */
function plainSvg(svg: SVGSVGElement, host: HTMLElement): void {
  for (const fo of svg.querySelectorAll('foreignObject')) {
    const label = fo.firstElementChild as HTMLElement
    const { g, w, h } = labelToSvg(label, host)
    const m = /translate\((-?\d+)%,\s*(-?\d+)%\)/.exec(label.style.transform)
    const x = Number(fo.getAttribute('x')) + (w * Number(m?.[1] ?? 0)) / 100
    const y = Number(fo.getAttribute('y')) + (h * Number(m?.[2] ?? 0)) / 100
    g.setAttribute('transform', `translate(${n(x)} ${n(y)})`)
    if (label.style.opacity !== '' && label.style.opacity !== '1') g.setAttribute('opacity', label.style.opacity)
    fo.replaceWith(g)
  }
  for (const t of svg.querySelectorAll<SVGTextElement>('text[dominant-baseline]')) {
    const y = t.getBBox().y + ascent(getComputedStyle(t))
    t.setAttribute('y', n(y))
    t.removeAttribute('dominant-baseline')
  }
}

/** Caja de todo lo que se ve, en px del SVG: lo recortado (curvas de unos ejes) solo cuenta dentro de su recorte. */
function visibleBox(svg: SVGSVGElement): { x: number; y: number; w: number; h: number } | null {
  const o = svg.getBoundingClientRect()
  let box: [number, number, number, number] | null = null
  for (const el of svg.querySelectorAll<SVGGraphicsElement>(
    'path, rect, ellipse, circle, line, polyline, text, image'
  )) {
    if (el.closest('clipPath') || el.parentElement?.closest('svg') !== svg) continue
    // Un recorte está siempre dentro de la caja de los ejes, que ya cuenta por su fondo.
    if (el.closest('[clip-path]')) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) continue
    const style = getComputedStyle(el)
    const half = style.stroke === 'none' || el.tagName === 'text' ? 0 : parseFloat(style.strokeWidth) / 2 || 0
    const q = [r.left - o.left - half, r.top - o.top - half, r.right - o.left + half, r.bottom - o.top + half]
    box = box
      ? [Math.min(box[0], q[0]), Math.min(box[1], q[1]), Math.max(box[2], q[2]), Math.max(box[3], q[3])]
      : [q[0], q[1], q[2], q[3]]
  }
  return box && { x: box[0], y: box[1], w: box[2] - box[0], h: box[3] - box[1] }
}

/** Reglas @font-face de las fuentes de KaTeX que usa el SVG. */
async function fontCss(svg: SVGSVGElement): Promise<string> {
  const used = new Map<string, string>()
  for (const t of svg.querySelectorAll('text')) {
    const s = getComputedStyle(t)
    const family = firstFamily(s.fontFamily)
    const bold = Number(s.fontWeight) >= 600
    const italic = s.fontStyle === 'italic'
    const file = fontFile(family, bold, italic)
    const load = Object.entries(FONTS).find(([path]) => path.endsWith(`/${file}`))?.[1]
    if (!load || used.has(file)) continue
    const style = `font-weight:${bold ? 'bold' : 'normal'};font-style:${italic ? 'italic' : 'normal'}`
    used.set(file, `@font-face{font-family:${family};${style};src:url(${await load()}) format("woff2")}`)
  }
  return [...used.values()].join('')
}

/** Dibujo como SVG a tamaño real; `w` y `h` en cm. null si no hay nada visible. */
export async function svgFigure(doc: Doc): Promise<{ svg: string; w: number; h: number } | null> {
  // Lo que en el lienzo es solo un aviso (función o ejes sin nada que dibujar, código sin convertir) no se exporta.
  const elements = doc.elements.filter(
    (e) =>
      !e.hidden &&
      e.type !== 'raw' &&
      !(e.type === 'image' && e.data === '') &&
      !(e.type === 'func' && funcPieces(e).length === 0) &&
      !(e.type === 'axis' && axisLimits(e) === null) &&
      !(e.type === 'axis3d' && limits3(e) === null)
  )
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:visible;z-index:-1'
  document.body.append(host)
  const mount = document.createElement('div')
  host.append(mount)
  const root = createRoot(mount)
  try {
    const viewport = { panX: 0, panY: 0, zoom: ZOOM }
    flushSync(() =>
      root.render(
        <svg xmlns={NS} overflow="visible" style={{ position: 'absolute', left: 0, top: 0 }}>
          {elements.map((el) => (
            <ElementView key={el.id} el={el} viewport={viewport} />
          ))}
        </svg>
      )
    )
    await document.fonts.ready
    const svg = mount.firstElementChild as SVGSVGElement
    plainSvg(svg, host)
    const box = visibleBox(svg)
    if (!box) return null
    const fonts = await fontCss(svg)

    const px = PX_PER_CM * ZOOM
    const m = MARGIN_CM * px
    const out = svg.cloneNode(true) as SVGSVGElement
    out.removeAttribute('style')
    out.removeAttribute('overflow')
    out.setAttribute('width', `${n((box.w + 2 * m) / px)}cm`)
    out.setAttribute('height', `${n((box.h + 2 * m) / px)}cm`)
    out.setAttribute('viewBox', [box.x - m, box.y - m, box.w + 2 * m, box.h + 2 * m].map(n).join(' '))
    for (const el of out.querySelectorAll('[data-id], [pointer-events]')) {
      el.removeAttribute('data-id')
      el.removeAttribute('pointer-events')
    }
    if (fonts !== '') {
      const style = svgEl('style', {})
      style.textContent = fonts
      out.prepend(style)
    }
    return {
      svg: `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(out)}\n`,
      w: (box.w + 2 * m) / px,
      h: (box.h + 2 * m) / px
    }
  } finally {
    root.unmount()
    host.remove()
  }
}
