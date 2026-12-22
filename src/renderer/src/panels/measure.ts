import { FONT_FAMILY } from '@/canvas/shapes/TextView'
import { renderLabel } from '@/canvas/latex'
import type { Measure } from '@/importer/nodes'
import { CM_PER_PT } from '@/importer/env'

/** Letra con la que se mide: grande, para que el redondeo a píxeles no cuente. */
const PX = 100

/** Mide textos y fórmulas con el navegador. `done()` quita del documento lo que usa para medir. */
export function domMeasure(): { measure: Measure; done: () => void } {
  const div = document.createElement('div')
  div.className = 'label'
  div.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;width:max-content;white-space:nowrap;line-height:1.2;font-size:${PX}px`
  div.style.fontFamily = FONT_FAMILY
  document.body.append(div)
  const cache = new Map<string, { w: number; h: number }>()
  return {
    measure: (text, pt) => {
      if (text === '') return { w: 0, h: 0 }
      let em = cache.get(text)
      if (!em) {
        div.innerHTML = renderLabel(text)
        em = { w: div.offsetWidth / PX, h: div.offsetHeight / PX }
        // TeX solo cuenta la altura de las letras; el navegador, la línea entera.
        const lines = text.split('\n').length
        em.h = Math.max(em.h - 0.45, 0.7 * lines)
        cache.set(text, em)
      }
      return { w: em.w * pt * CM_PER_PT, h: em.h * pt * CM_PER_PT }
    },
    done: () => div.remove()
  }
}
