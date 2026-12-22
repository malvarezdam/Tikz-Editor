// Colores y grosores con nombre de TikZ/xcolor. Los usan el panel de estilo y la exportación.

export interface NamedColor {
  name: string
  /** `#rrggbb` en minúsculas */
  hex: string
}

/** Colores base de xcolor con su valor exacto. */
export const XCOLORS: NamedColor[] = [
  { name: 'black', hex: '#000000' },
  { name: 'darkgray', hex: '#404040' },
  { name: 'gray', hex: '#808080' },
  { name: 'lightgray', hex: '#bfbfbf' },
  { name: 'white', hex: '#ffffff' },
  { name: 'red', hex: '#ff0000' },
  { name: 'orange', hex: '#ff8000' },
  { name: 'yellow', hex: '#ffff00' },
  { name: 'lime', hex: '#bfff00' },
  { name: 'green', hex: '#00ff00' },
  { name: 'olive', hex: '#808000' },
  { name: 'teal', hex: '#008080' },
  { name: 'cyan', hex: '#00ffff' },
  { name: 'blue', hex: '#0000ff' },
  { name: 'violet', hex: '#800080' },
  { name: 'purple', hex: '#bf0040' },
  { name: 'magenta', hex: '#ff00ff' },
  { name: 'pink', hex: '#ffbfbf' },
  { name: 'brown', hex: '#bf8040' }
]

/** Colores de XCOLORS con tono (sin negro, grises ni blanco): los que tienen fila de tintes en el panel. */
export const TINTABLE: NamedColor[] = XCOLORS.slice(5)

/** Grosores con nombre de TikZ, en pt. */
export const LINE_WIDTHS: { name: string; pt: number }[] = [
  { name: 'ultra thin', pt: 0.1 },
  { name: 'very thin', pt: 0.2 },
  { name: 'thin', pt: 0.4 },
  { name: 'semithick', pt: 0.6 },
  { name: 'thick', pt: 0.8 },
  { name: 'very thick', pt: 1.2 },
  { name: 'ultra thick', pt: 1.6 }
]

/** Mezcla `hex` con blanco como xcolor `color!pct`: pct = 100 es el color puro, 0 es blanco. */
export function mixWhite(hex: string, pct: number): string {
  const t = pct / 100
  const out = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16)
    return Math.round(255 - (255 - v) * t)
      .toString(16)
      .padStart(2, '0')
  })
  return '#' + out.join('')
}
