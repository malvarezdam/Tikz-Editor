import type { FuncElement } from '@/model/types'
import { funcGeom, funcVar } from '@/model/funcgeom'
import { exprToTikz, hasExtremeConst } from '@/math/toTikz'
import { fmt, fmtPoint } from './fmt'
import type { ColorNamer } from './color'
import { pathStyle } from './options'
import type { ElementCode } from './nodes'
import { arrowOption, labelNode } from './paths'

/** `samples` por defecto de TikZ: no se escribe. */
const TIKZ_SAMPLES = 25
/** Decimales de las escalas: un error de redondeo aquí se multiplica por el tamaño de la curva. */
const SCALE_DECIMALS = 4

/** Una coordenada con paréntesis o comas tiene que ir entre llaves. */
export function coord(code: string): string {
  return /[(),?]/.test(code) ? `{${code}}` : code
}

/**
 * Código de una función: `\draw[domain=-pi:pi, samples=50, smooth] plot (\x, {sin(deg(\x))});`
 * - Paramétrica: `variable=\t`. Origen fuera del (0,0): `shift=`; escalas distintas de 1: `scale=`, `xscale=`, `yscale=`.
 * - Si solo existe en parte del dominio o tiene asíntotas, un `plot[domain=…]` por tramo.
 * - Si TeX no puede calcularla (números demasiado grandes o pequeños), sale con sus puntos: `plot coordinates {…}`.
 * Devuelve null si está oculta o si no dibuja nada.
 */
export function funcCode(el: FuncElement, colors: ColorNamer, decimals: number): ElementCode | null {
  if (el.hidden) return null
  const g = funcGeom(el)
  if (!g || g.pieces.length === 0) return null
  const ps = pathStyle(el.style, colors, decimals)
  if (ps.cmd === '\\path' && el.text.trim() === '') return null
  const arrow =
    el.style.stroke === null ? { opt: null, lib: null } : arrowOption(el.style.arrowStart, el.style.arrowEnd)
  const v = funcVar(el.mode)
  const x = el.mode === 'param' ? exprToTikz(el.exprX, v) : `\\${v}`
  const y = exprToTikz(el.exprY, v)
  const label = labelNode(el, colors, 'right')
  const geom: string[] = []
  let body: string

  const extreme = hasExtremeConst(el.exprY, v) || (el.mode === 'param' && hasExtremeConst(el.exprX, v))
  if (g.overflow || extreme || x === null || y === null) {
    if (el.smooth) geom.push('smooth')
    const plots = g.pieces.map((p) => {
      const pts = p.pts.map((q) => fmtPoint({ x: q.x + el.pos.x, y: q.y + el.pos.y }, decimals))
      return ` plot coordinates {${pts.join(' ')}}`
    })
    body = plots.join('')
  } else {
    const end = (t: number, src: string, whole: number): string => (t === whole ? exprToTikz(src, '')! : fmt(t, 6))
    const domains = g.pieces.map((p) => `domain=${end(p.a, el.min, g.min)}:${end(p.b, el.max, g.max)}`)
    if (el.mode === 'param') geom.push(`variable=\\${v}`)
    if (domains.length === 1) geom.push(domains[0])
    if (el.samples !== TIKZ_SAMPLES) geom.push(`samples=${el.samples}`)
    if (el.smooth) geom.push('smooth')
    if (el.pos.x !== 0 || el.pos.y !== 0) geom.push(`shift={${fmtPoint(el.pos, decimals)}}`)
    const sx = fmt(el.scaleX, SCALE_DECIMALS)
    const sy = fmt(el.scaleY, SCALE_DECIMALS)
    if (sx === sy) {
      if (sx !== '1') geom.push(`scale=${sx}`)
    } else {
      if (sx !== '1') geom.push(`xscale=${sx}`)
      if (sy !== '1') geom.push(`yscale=${sy}`)
    }
    const pt = `(${coord(x)}, ${coord(y)})`
    body = domains.length === 1 ? ` plot ${pt}` : domains.map((d) => ` plot[${d}] ${pt}`).join('')
  }
  return {
    cmd: ps.cmd,
    style: arrow.opt ? [arrow.opt, ...ps.opts] : ps.opts,
    geom,
    body: `${body}${label};`,
    libs: arrow.lib ? [arrow.lib] : []
  }
}
