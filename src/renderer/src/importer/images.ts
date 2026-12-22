// \includegraphics dentro de un nodo → imagen.
import type { ImageData } from '@/model/images'
import { dataMime, fitExt, isFileName, MISSING_RATIO } from '@/model/images'
import { naturalSize } from '@/model/imagemeta'
import { CM_PER_PT, length, number } from './env'
import { clean, Cursor, ParseFail, unbrace } from './lexer'
import { parseOpts } from './optparse'
import { tr } from '../../../shared/i18n'

/** Da la imagen que se llama así, o null si no se tiene. */
export type ImageLookup = (file: string) => ImageData | null

/** Una imagen ya interpretada, a falta de colocarla. */
export interface ImagePlan {
  file: string
  data: string
  ratio: number
  keep: boolean
  w: number
  h: number
  /** Giro de la opción `angle`. */
  angle: number
  /** Falta el archivo y el alto es supuesto. */
  guess: boolean
}

/** ¿Es el contenido de un nodo una sola imagen? null si no lleva ninguna. */
export function planImage(tex: string, lookup: ImageLookup): ImagePlan | null {
  if (!/\\includegraphics(?![A-Za-z])/.test(tex)) return null
  const c = new Cursor(unbrace(tex.replace(/^\s*\\centering(?![A-Za-z])/, '')))
  const mixed = new ParseFail(tr('Una imagen junto a otro contenido en un nodo no se admite.'))
  if (c.eatCommand() !== 'includegraphics') throw mixed
  c.eat('*')
  const opts = parseOpts(c.group('[') ?? '')
  const file = clean(c.need('{', tr('el nombre de la imagen')))
  if (!c.end) throw mixed
  if (!isFileName(file)) throw new ParseFail(tr('El nombre de imagen «{0}» no se admite.', file))
  const img = lookup(file)

  let w: number | null = null
  let h: number | null = null
  let scale: number | null = null
  let angle = 0
  let fit = false
  for (const { key, value } of opts) {
    if (key === 'keepaspectratio') fit = value !== 'false'
    else if (key === 'angle') angle += number(value, tr('ángulo'))
    else if (key === 'width' || key === 'height' || key === 'totalheight') {
      // Tras `angle`, las medidas son las de la imagen ya girada.
      if (angle !== 0) throw new ParseFail(tr('El tamaño de una imagen después de `angle` no se admite.'))
      if (/\\(text|line|column|paper|h)(width|height|size)/.test(value ?? ''))
        throw new ParseFail(tr('El tamaño «{0}» depende del documento: pon una medida, como 4cm.', value))
      const v = length(value, CM_PER_PT)
      if (!(v > 0)) throw new ParseFail(tr('El tamaño «{0}» de la imagen no se admite.', value))
      if (key === 'width') w = v
      else h = v
    } else if (key === 'scale') scale = number(value, tr('escala'))
    else throw new ParseFail(tr('La opción «{0}» de \\includegraphics no se admite.', key))
  }
  if (scale !== null && (w !== null || h !== null || scale <= 0))
    throw new ParseFail(tr('Escalar una imagen que ya lleva tamaño no se admite.'))
  const name = img ? fitExt(file, dataMime(img.data)!) : file
  const base = { file: name, data: img?.data ?? '', ratio: img?.ratio ?? 0, angle }
  if (w !== null && h !== null && !fit) return { ...base, keep: false, w, h, guess: false }
  if (w !== null && h === null) return { ...base, keep: true, w, h: w / (img?.ratio || MISSING_RATIO), guess: !img }
  if (!img) throw new ParseFail(tr('Falta la imagen «{0}» y sin ella no se conoce su tamaño.', file))
  if (h !== null) {
    const wide = h * img.ratio
    const width = w === null ? wide : Math.min(w, wide)
    return { ...base, keep: true, w: width, h: width / img.ratio, guess: false }
  }
  const size = naturalSize(img.data)
  if (!size) throw new ParseFail(tr('No se conoce el tamaño de la imagen «{0}».', file))
  const width = size.w * (scale ?? 1)
  return { ...base, keep: true, w: width, h: width / img.ratio, guess: false }
}
