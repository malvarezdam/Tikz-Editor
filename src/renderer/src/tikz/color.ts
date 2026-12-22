import { mixWhite, XCOLORS } from '@/model/palette'

/** Porcentajes de tinte que se reconocen (`blue!20`). */
const TINT_PCTS = Array.from({ length: 19 }, (_, i) => (i + 1) * 5)

/**
 * Nombre xcolor de un color `#rrggbb` exacto: base (`red`) o tinte con blanco (`blue!20`).
 * Primero los colores base; luego los tintes en el orden de XCOLORS y de menor a mayor porcentaje.
 * Sin nombre: null.
 */
export function xcolorName(hex: string): string | null {
  const h = hex.toLowerCase()
  const base = XCOLORS.find((c) => c.hex === h)
  if (base) return base.name
  for (const c of XCOLORS) {
    if (c.name === 'white') continue
    for (const p of TINT_PCTS) {
      if (mixWhite(c.hex, p) === h) return `${c.name}!${p}`
    }
  }
  return null
}

/** Da nombre a los colores de una exportación. Los que no tienen nombre xcolor se definen como c1, c2… */
export class ColorNamer {
  private defined = new Map<string, string>()

  /** Nombre a usar en TikZ. Un color sin nombre recibe el siguiente `cN` la primera vez que aparece. */
  name(hex: string): string {
    const known = xcolorName(hex)
    if (known) return known
    const h = hex.toLowerCase()
    let n = this.defined.get(h)
    if (!n) {
      n = `c${this.defined.size + 1}`
      this.defined.set(h, n)
    }
    return n
  }

  /** Líneas `\definecolor{c1}{HTML}{RRGGBB}` en orden de aparición. */
  definitions(): string[] {
    return [...this.defined].map(([h, n]) => `\\definecolor{${n}}{HTML}{${h.slice(1).toUpperCase()}}`)
  }
}
