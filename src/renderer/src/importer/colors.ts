// Colores de xcolor: nombres, mezclas (`red!50!black`) y \definecolor.
import { mixWhite, XCOLORS } from '@/model/palette'

function hex(rgb: number[]): string | null {
  if (rgb.length !== 3 || rgb.some((v) => !Number.isFinite(v))) return null
  const h = (v: number): string =>
    Math.min(Math.max(Math.round(v), 0), 255)
      .toString(16)
      .padStart(2, '0')
  return '#' + rgb.map(h).join('')
}

function rgbOf(color: string): number[] {
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
}

function mix(a: string, pct: number, b: string): string {
  if (b === '#ffffff') return mixWhite(a, pct)
  const [p, q] = [rgbOf(a), rgbOf(b)]
  return hex(p.map((v, i) => (v * pct + q[i] * (100 - pct)) / 100))!
}

/** Color `#rrggbb` de una expresión de xcolor, o null si no se conoce. `custom`: los definidos en el código. */
export function parseColor(spec: string, custom: ReadonlyMap<string, string>): string | null {
  const named = (n: string): string | null => custom.get(n) ?? XCOLORS.find((c) => c.name === n)?.hex ?? null
  const parts = spec
    .trim()
    .split('!')
    .map((s) => s.trim())
  let c = named(parts[0])
  for (let i = 1; c !== null && i < parts.length; i += 2) {
    const pct = Number(parts[i])
    const other = parts[i + 1] === undefined ? '#ffffff' : named(parts[i + 1])
    if (parts[i] === '' || !(pct >= 0 && pct <= 100) || other === null) return null
    c = mix(c, pct, other)
  }
  return c
}

/** Color de \definecolor{…}{model}{spec}. */
export function modelColor(model: string, spec: string): string | null {
  if (model === 'HTML') return /^[0-9a-f]{6}$/i.test(spec) ? `#${spec.toLowerCase()}` : null
  const v = spec.split(',').map((s) => (s.trim() === '' ? NaN : Number(s)))
  if (model === 'rgb') return hex(v.map((x) => x * 255))
  if (model === 'RGB') return hex(v)
  if (model === 'gray' && v.length === 1) return hex([v[0], v[0], v[0]].map((x) => x * 255))
  if (model === 'cmyk' && v.length === 4) return hex(v.slice(0, 3).map((x) => 255 * (1 - Math.min(1, x + v[3]))))
  return null
}
