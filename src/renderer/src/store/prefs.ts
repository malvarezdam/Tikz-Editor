// Preferencias para los dibujos nuevos. Cada dibujo guarda las suyas; estas se recuerdan en el equipo.
import type { Doc, DocSettings } from '@/model/types'
import { emptyDoc } from '@/model/defaults'
import { readSettings } from '@/io/file'

const KEY = 'settings'

export function loadPrefs(): DocSettings {
  try {
    return readSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return readSettings({})
  }
}

export function savePrefs(s: DocSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Sin almacenamiento, los ajustes solo valen para este dibujo.
  }
}

/** Dibujo vacío con las preferencias del usuario. */
export function newDoc(): Doc {
  return { ...emptyDoc(), settings: loadPrefs() }
}
