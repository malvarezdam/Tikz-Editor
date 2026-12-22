// Idioma de la aplicación. Los textos se escriben en español en el código y `tr` da su versión inglesa si hace falta.
import { EN } from './en'

export type Lang = 'es' | 'en'

/** La ventana lo recibe en su dirección (`?lang=en`), así ya vale al cargar los módulos. */
let lang: Lang = typeof location !== 'undefined' && /[?&]lang=en\b/.test(location.search) ? 'en' : 'es'

export function getLang(): Lang {
  return lang
}

export function setLang(l: Lang): void {
  lang = l
}

/** Texto en el idioma actual, con {0}, {1}… sustituidos por `args`. */
export function tr(es: string, ...args: (string | number | null | undefined)[]): string {
  const s = lang === 'en' ? (EN[es] ?? es) : es
  return args.length === 0 ? s : s.replace(/\{(\d)\}/g, (all, i: string) => String(args[Number(i)] ?? all))
}
