import type { MouseEvent } from 'react'
import type { Element, Id } from '@/model/types'
import { layerLabel } from '@/model/labels'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { useUi } from '@/store/ui'
import { tr } from '../../../shared/i18n'

const ICON = {
  width: 14,
  height: 14,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.3,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg {...ICON}>
      <path d="M1.5 8 C4 3.5 12 3.5 14.5 8 C12 12.5 4 12.5 1.5 8 Z" />
      <circle cx="8" cy="8" r="2" />
      {hidden && <path d="M2.5 13.5 L13.5 2.5" />}
    </svg>
  )
}

function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg {...ICON}>
      <rect x="3.5" y="7" width="9" height="7" rx="1" />
      <path d={locked ? 'M5.5 7 V5 A2.5 2.5 0 0 1 10.5 5 V7' : 'M5.5 7 V5 A2.5 2.5 0 0 1 10.3 4'} />
    </svg>
  )
}

/** Alterna `hidden` o `locked` como un paso de deshacer (false se guarda quitando la propiedad). */
function toggle(id: Id, key: 'hidden' | 'locked'): void {
  record(() =>
    useDoc.getState().updateElement(id, (d) => {
      if (d[key]) delete d[key]
      else d[key] = true
    })
  )
}

/**
 * Lista de capas: un elemento por fila, el de más arriba primero (orden Z inverso). Clic = seleccionar solo esa
 * fila (aunque sea parte de un grupo); Shift+clic = añadir o quitar. Botones para ocultar y bloquear.
 */
export default function LayersPanel() {
  const elements = useDoc((s) => s.doc.elements)
  const selection = useUi((s) => s.selection)
  const rows: Element[] = [...elements].reverse()

  function onRowClick(e: MouseEvent, id: Id): void {
    const ui = useUi.getState()
    if (!e.shiftKey) ui.select([id])
    else if (ui.selection.includes(id)) ui.select(ui.selection.filter((s) => s !== id))
    else ui.select([...ui.selection, id])
  }

  return (
    <section className="panel">
      <div className="panel-title">{tr('Capas')}</div>
      {rows.length === 0 ? (
        <p className="muted">{tr('Sin elementos.')}</p>
      ) : (
        <ul className="layers">
          {rows.map((el) => (
            <li
              key={el.id}
              className={
                'layer-row' +
                (selection.includes(el.id) ? ' selected' : '') +
                (el.hidden ? ' is-hidden' : '') +
                (el.group ? ' in-group' : '')
              }
              onClick={(e) => onRowClick(e, el.id)}
            >
              <span className="layer-name">{layerLabel(el)}</span>
              <button
                type="button"
                className="layer-btn"
                title={el.hidden ? tr('Mostrar') : tr('Ocultar')}
                aria-label={el.hidden ? tr('Mostrar') : tr('Ocultar')}
                onClick={(e) => {
                  e.stopPropagation()
                  toggle(el.id, 'hidden')
                }}
              >
                <EyeIcon hidden={!!el.hidden} />
              </button>
              <button
                type="button"
                className={'layer-btn' + (el.locked ? ' on' : '')}
                title={el.locked ? tr('Desbloquear') : tr('Bloquear')}
                aria-label={el.locked ? tr('Desbloquear') : tr('Bloquear')}
                onClick={(e) => {
                  e.stopPropagation()
                  toggle(el.id, 'locked')
                }}
              >
                <LockIcon locked={!!el.locked} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
