import { useEffect, useRef } from 'react'
import { useUi } from '@/store/ui'
import { TOOLS } from './Toolbar'
import { tr } from '../../../shared/i18n'

const GROUPS: { title: string; keys: [string, string][] }[] = [
  {
    title: tr('Herramientas'),
    keys: [
      ...TOOLS.map((t): [string, string] => [t.key.toUpperCase(), t.label]),
      ['S', tr('Galería de símbolos')],
      ['I', tr('Insertar imagen')],
      ['Esc', tr('Volver a Seleccionar')]
    ]
  },
  {
    title: tr('Edición'),
    keys: [
      ['Ctrl+Z / Ctrl+Y', tr('Deshacer / rehacer')],
      ['Ctrl+X, C, V', tr('Cortar, copiar, pegar (también imágenes)')],
      ['Ctrl+D', tr('Duplicar')],
      ['Ctrl+R', tr('Girar 90°')],
      [tr('Supr'), tr('Borrar')],
      ['Ctrl+A', tr('Seleccionar todo')],
      [tr('Ctrl+G / Ctrl+Mayús+G'), tr('Agrupar / desagrupar')],
      [tr('Flechas'), tr('Mover un paso de rejilla')],
      [tr('Mayús+flechas'), tr('Mover 1 cm')],
      ['Ctrl+↑ / Ctrl+↓', tr('Subir o bajar un puesto')],
      [tr('Ctrl+Mayús+↑ / ↓'), tr('Traer al frente / enviar al fondo')]
    ]
  },
  {
    title: tr('Ratón'),
    keys: [
      [tr('Mayús+clic'), tr('Añadir a la selección')],
      [tr('Doble clic'), tr('Editar el texto o la expresión')],
      [tr('Rueda'), tr('Acercar o alejar')],
      [tr('Botón central'), tr('Desplazar el lienzo')],
      [tr('Mayús+clic con un símbolo'), tr('Ponerlo y seguir poniendo más')],
      [tr('Alt+arrastrar'), tr('Girar la vista de unos ejes 3D')],
      [tr('Intro o doble clic'), tr('Terminar una línea')]
    ]
  },
  {
    title: tr('Archivo y vista'),
    keys: [
      ['Ctrl+N / Ctrl+O', tr('Nuevo / abrir')],
      [tr('Ctrl+S / Ctrl+Mayús+S'), tr('Guardar / guardar como')],
      ['Ctrl+I', tr('Importar código TikZ')],
      ['Ctrl+E', tr('Exportar a LaTeX')],
      [tr('Ctrl+Mayús+E'), tr('Exportar a SVG')],
      ['Ctrl+0', tr('Ver todo el dibujo')],
      ['Ctrl++ / Ctrl+-', tr('Acercar / alejar')],
      ['Ctrl+,', tr('Preferencias')]
    ]
  }
]

/** Lista de atajos (F1). */
export default function HelpDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const close = (): void => useUi.getState().setDialog(null)
  return (
    <dialog ref={ref} className="import-dialog help-dialog" onClose={close} onKeyDown={(e) => e.stopPropagation()}>
      <div className="import-body">
        <h2>{tr('Atajos de teclado')}</h2>
        <div className="help-groups">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <div className="panel-title">{g.title}</div>
              <dl>
                {g.keys.map(([k, what]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <div className="import-foot">
          <span style={{ marginLeft: 'auto' }} />
          <button type="button" className="primary-btn" onClick={close}>
            {tr('Cerrar')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
