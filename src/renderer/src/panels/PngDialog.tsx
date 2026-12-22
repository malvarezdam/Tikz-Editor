import { useEffect, useRef, useState } from 'react'
import { exportPng } from '@/io/commands'
import { useUi } from '@/store/ui'
import { tr } from '../../../shared/i18n'

const DPI = [96, 150, 300, 600, 1200]
/** Última elección, mientras la aplicación esté abierta. */
let last = { dpi: 300, transparent: false }

/** Resolución y fondo antes de exportar el dibujo como PNG. */
export default function PngDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  const [opts, setOpts] = useState(last)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const close = (): void => useUi.getState().setDialog(null)
  return (
    <dialog ref={ref} className="import-dialog png-dialog" onClose={close} onKeyDown={(e) => e.stopPropagation()}>
      <form
        className="import-body"
        onSubmit={(e) => {
          e.preventDefault()
          last = opts
          close()
          exportPng(opts.dpi, opts.transparent)
        }}
      >
        <h2>{tr('Exportar como PNG')}</h2>
        <label className="field">
          <span>{tr('Resolución')}</span>
          <select value={opts.dpi} onChange={(e) => setOpts({ ...opts, dpi: Number(e.target.value) })} autoFocus>
            {DPI.map((d) => (
              <option key={d} value={d}>
                {d} {tr('ppp')}
                {d === 96 ? tr(' (pantalla)') : d === 300 ? tr(' (impresión)') : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="field-check">
          <input
            type="checkbox"
            checked={opts.transparent}
            onChange={(e) => setOpts({ ...opts, transparent: e.target.checked })}
          />
          <span>{tr('Fondo transparente')}</span>
        </label>
        <div className="import-foot">
          <span style={{ marginLeft: 'auto' }} />
          <button type="button" className="copy-btn" onClick={close}>
            {tr('Cancelar')}
          </button>
          <button type="submit" className="primary-btn">
            {tr('Exportar…')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
