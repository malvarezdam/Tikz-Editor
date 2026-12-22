import { create } from 'zustand'
import type { Doc } from '@/model/types'
import { useDoc } from './doc'
import { tr } from '../../../shared/i18n'

export const UNTITLED = tr('Sin título')

interface FileState {
  /** Nombre del archivo actual sin extensión, o null si aún no se ha guardado. */
  name: string | null
  /** El documento tal como está en el disco (o el vacío del principio). */
  saved: Doc
  /** Mensaje breve en la barra superior ("Guardado"), o ''. */
  notice: string
  setSaved: (name: string | null, saved: Doc) => void
  setNotice: (notice: string) => void
}

export const useFile = create<FileState>()((set) => ({
  name: null,
  saved: useDoc.getState().doc,
  notice: '',
  setSaved: (name, saved) => set({ name, saved }),
  setNotice: (notice) => set({ notice })
}))

/** ¿Hay cambios sin guardar? Compara instantáneas: deshacer hasta lo guardado vuelve a dar false. */
export function isDirty(doc: Doc, saved: Doc): boolean {
  return doc.elements !== saved.elements || doc.settings !== saved.settings
}
