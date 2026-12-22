import { useState } from 'react'
import type { Id } from '@/model/types'
import { nameError } from '@/model/names'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { tr } from '../../../shared/i18n'

interface Props {
  id: Id
  /** Nombre guardado ('' = sin nombre) */
  value: string
}

/**
 * Nombre TikZ del nodo. Se guarda mientras se escribe solo si es válido (ver nameError); si no, el campo se marca
 * en rojo con el motivo y el documento conserva el último nombre válido.
 */
export default function NameField({ id, value }: Props) {
  const [draft, setDraft] = useState(value)
  const error = useDoc((s) => nameError(s.doc.elements, id, draft.trim()))

  return (
    <label className="field field-wide">
      <span>{tr('Nombre del nodo (TikZ)')}</span>
      <input
        type="text"
        className={error ? 'invalid' : undefined}
        value={draft}
        placeholder={tr('automático (n1, n2…) si hace falta')}
        spellCheck={false}
        onChange={(e) => {
          const text = e.target.value
          setDraft(text)
          const name = text.trim()
          if (nameError(useDoc.getState().doc.elements, id, name) !== null) return
          record(
            () =>
              useDoc.getState().updateElement(id, (d) => {
                if (name === '') delete d.name
                else d.name = name
              }),
            `name:${id}`
          )
        }}
      />
      {error && <span className="field-error">{error}</span>}
    </label>
  )
}
