// Idioma elegido, recordado en el equipo. La primera vez, el de Windows: español si lo es; si no, inglés.
import { readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import type { Lang } from '../shared/i18n'

const file = (): string => join(app.getPath('userData'), 'lang.txt')

/** Llamar con la aplicación ya lista. */
export function readLang(): Lang {
  try {
    const l = readFileSync(file(), 'utf8').trim()
    if (l === 'es' || l === 'en') return l
  } catch {
    // Primer arranque.
  }
  return app.getLocale().startsWith('es') ? 'es' : 'en'
}

export async function writeLang(lang: Lang): Promise<void> {
  await writeFile(file(), lang, 'utf8')
}
