// \pic → símbolo de la biblioteca, si su definición es la de la aplicación.
import type { Point, SymbolElement } from '@/model/types'
import { makeSymbol } from '@/model/defaults'
import { normalizeDeg } from '@/model/props'
import { SYMBOLS } from '@/symbols/library'
import { isOwnPic } from '@/tikz/symbols'
import type { NodeSpec } from './ast'
import { resolve, type Names } from './coords'
import { applyOpts, cloneEnv, toStyle, type Env } from './env'
import { ParseFail } from './lexer'
import { parts } from './matrix'
import { tr } from '../../../shared/i18n'

export function readSymbol(spec: NodeSpec, outer: Env, names: Names, cur: Point, notes: Set<string>): SymbolElement {
  const id = (spec.text ?? '').trim()
  const code = outer.pics.get(id)
  // Sin definición basta el nombre: la aplicación la escribe al exportar. Una definición ajena sí manda.
  if (code === undefined ? !SYMBOLS.has(id) : !isOwnPic(id, code))
    throw new ParseFail(tr('El dibujo «{0}» (\\pic) no es de la biblioteca.', id))
  const env = cloneEnv(outer)
  env.look.drawOn = true
  env.look.fillOn = false
  // Las opciones de un \pic cuentan desde su sitio, dentro de la transformación de la figura.
  const at = spec.at ? resolve(spec.at, outer, names, cur).p : cur
  env.m = { ...outer.m, e: at.x, f: at.y }
  applyOpts(env, spec.opts, 'path', notes)
  const p = parts(env.m)
  if (!p) throw new ParseFail(tr('Un \\pic inclinado no se admite.'))
  const s = SYMBOLS.get(id)!
  const el = makeSymbol({ x: env.m.e, y: env.m.f }, id)
  el.w = s.w * p.sx
  el.h = s.h * p.sy
  el.flip = p.flip
  // Reflejado, el eje x apunta al revés: el giro se mide en el eje y.
  const rot = normalizeDeg((Math.atan2(-env.m.c, env.m.d) * 180) / Math.PI)
  if (rot !== 0) el.rotate = rot
  el.style = { ...toStyle(env.look), arrowStart: 'none', arrowEnd: 'none', textColor: '#000000' }
  return el
}
