import { useState } from 'react'
import type { ImageElement } from '@/model/types'
import { fitHeight, imageAssets, isFileName } from '@/model/images'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { replaceImage } from '@/io/image'
import { notice, tryFile } from '@/io/commands'
import { tr } from '../../../shared/i18n'

/** Archivo y proporción de una imagen. */
export default function ImagePanel({ el }: { el: ImageElement }) {
  const [draft, setDraft] = useState<string | null>(null)
  const missing = el.data === ''
  const edit = (recipe: (d: ImageElement) => void, tag?: string): void =>
    record(() => useDoc.getState().updateElement(el.id, (d) => void (d.type === 'image' && recipe(d))), tag)

  const save = (): Promise<void> =>
    tryFile(tr('No se ha podido guardar la imagen.'), async () => {
      const [file] = imageAssets([{ ...el, hidden: false }]).files
      const r = file && (await window.api?.saveImage(file))
      if (r) notice(tr('Guardada: {0}', r.name))
    })

  return (
    <>
      {missing && (
        <p className="field-error">
          {tr('Falta el archivo de esta imagen. Elígelo para verla en el dibujo; el código se exporta igualmente.')}
        </p>
      )}
      <div className="btn-row">
        <button
          type="button"
          className="text-btn"
          onClick={() => void tryFile(tr('No se ha podido abrir la imagen.'), () => replaceImage(el.id))}
        >
          {missing ? tr('Elegir imagen…') : tr('Cambiar imagen…')}
        </button>
        {!missing && (
          <button type="button" className="text-btn" onClick={() => void save()}>
            {tr('Guardar archivo…')}
          </button>
        )}
      </div>
      <label className="field field-wide">
        <span>{tr('Nombre del archivo en LaTeX')}</span>
        <input
          type="text"
          spellCheck={false}
          className={draft !== null ? 'invalid' : ''}
          value={draft ?? el.file}
          onChange={(e) => {
            const file = e.target.value
            if (!isFileName(file)) {
              setDraft(file)
              return
            }
            setDraft(null)
            edit((d) => void (d.file = file), `file:${el.id}`)
          }}
          onBlur={() => setDraft(null)}
        />
        {draft !== null && (
          <span className="field-error">{tr('El nombre está vacío o tiene símbolos que LaTeX no admite.')}</span>
        )}
      </label>
      {!missing && (
        <p className="field-note">
          {tr(
            '«Exportar a LaTeX» deja la imagen junto al .tex. Si copias el código, guarda el archivo en la carpeta de tu documento'
          )}
          {/svg\+xml/.test(el.data.slice(0, 30)) ? tr(' (en PDF, porque LaTeX no lee SVG)') : ''}.
        </p>
      )}
      <label className="field-check">
        <input
          type="checkbox"
          checked={el.keep}
          onChange={(e) => {
            const keep = e.target.checked
            edit((d) => {
              d.keep = keep
              fitHeight(d)
            })
          }}
        />
        <span>{tr('Mantener la proporción')}</span>
      </label>
    </>
  )
}
