import { useEffect, useRef, useState } from 'react'
import type { DocSettings } from '@/model/types'
import { readSettings } from '@/io/file'
import { useDoc } from '@/store/doc'
import { savePrefs } from '@/store/prefs'
import { useUi } from '@/store/ui'
import NumField from './NumField'
import { tr } from '../../../shared/i18n'

/** Preferencias del dibujo: lienzo y código exportado. */
export default function SettingsDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  const [s, setS] = useState<DocSettings>(() => useDoc.getState().doc.settings)
  const [forNew, setForNew] = useState(true)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const close = (): void => useUi.getState().setDialog(null)
  const patch = (p: Partial<DocSettings>): void => setS((old) => readSettings({ ...old, ...p }))
  const check = (key: 'snap' | 'showGrid' | 'header', label: string) => (
    <label className="field-check">
      <input type="checkbox" checked={s[key]} onChange={(e) => patch({ [key]: e.target.checked })} />
      <span>{label}</span>
    </label>
  )

  function accept(): void {
    const { doc, setDoc } = useDoc.getState()
    const changed = (Object.keys(s) as (keyof DocSettings)[]).some((k) => s[k] !== doc.settings[k])
    if (changed) setDoc({ ...doc, settings: s })
    if (forNew) savePrefs(s)
    close()
  }

  return (
    <dialog ref={ref} className="import-dialog small-dialog" onClose={close} onKeyDown={(e) => e.stopPropagation()}>
      <form
        className="import-body"
        onSubmit={(e) => {
          e.preventDefault()
          accept()
        }}
      >
        <h2>{tr('Preferencias')}</h2>
        <section>
          <div className="panel-title">{tr('Lienzo')}</div>
          {check('showGrid', tr('Ver la rejilla'))}
          {check('snap', tr('Ajustar a la rejilla al dibujar y mover'))}
          <div className="field-grid">
            <NumField
              label={tr('Paso de la rejilla (cm)')}
              value={s.gridStep}
              onChange={(gridStep) => patch({ gridStep })}
            />
          </div>
        </section>
        <section>
          <div className="panel-title">{tr('Código TikZ')}</div>
          <div className="field-grid">
            <NumField label={tr('Escala (1 = tamaño real)')} value={s.scale} onChange={(scale) => patch({ scale })} />
            <label className="field">
              <span>{tr('Decimales')}</span>
              <select value={s.decimals} onChange={(e) => patch({ decimals: Number(e.target.value) })}>
                {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="field-note">
            {tr(
              'La escala cambia las medidas del código, no las letras ni los grosores. Con 0 o 1 decimales las figuras se mueven un poco.'
            )}
          </p>
          {check('header', tr('Empezar con los paquetes necesarios, en comentarios'))}
        </section>
        <div className="import-foot">
          <label className="field-check">
            <input type="checkbox" checked={forNew} onChange={(e) => setForNew(e.target.checked)} />
            <span>{tr('Usar también en los dibujos nuevos')}</span>
          </label>
          <button type="button" className="copy-btn" onClick={close}>
            {tr('Cancelar')}
          </button>
          <button type="submit" className="primary-btn">
            {tr('Aceptar')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
