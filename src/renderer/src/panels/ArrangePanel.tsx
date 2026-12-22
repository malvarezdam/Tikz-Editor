import type { ReactNode } from 'react'
import type { Id } from '@/model/types'
import { alignMoves, distributeMoves, type AlignMode, type DistributeMode, type UnitMove } from '@/model/arrange'
import { selectionUnits } from '@/model/groups'
import { useDoc, type ZOrder } from '@/store/doc'
import { record } from '@/store/history'
import { useUi } from '@/store/ui'
import { tr } from '../../../shared/i18n'

/** Atributos comunes de los iconos de 16×16. */
const ICON = {
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.2
}

const ALIGN: { mode: AlignMode; label: string; icon: ReactNode }[] = [
  {
    mode: 'left',
    label: tr('Alinear a la izquierda'),
    icon: (
      <svg {...ICON}>
        <path d="M2 1.5 V14.5" />
        <rect x="4" y="3.5" width="9" height="3" />
        <rect x="4" y="9.5" width="6" height="3" />
      </svg>
    )
  },
  {
    mode: 'hcenter',
    label: tr('Centrar en horizontal'),
    icon: (
      <svg {...ICON}>
        <path d="M8 1.5 V14.5" />
        <rect x="3" y="3.5" width="10" height="3" />
        <rect x="5" y="9.5" width="6" height="3" />
      </svg>
    )
  },
  {
    mode: 'right',
    label: tr('Alinear a la derecha'),
    icon: (
      <svg {...ICON}>
        <path d="M14 1.5 V14.5" />
        <rect x="3" y="3.5" width="9" height="3" />
        <rect x="6" y="9.5" width="6" height="3" />
      </svg>
    )
  },
  {
    mode: 'top',
    label: tr('Alinear arriba'),
    icon: (
      <svg {...ICON}>
        <path d="M1.5 2 H14.5" />
        <rect x="3.5" y="4" width="3" height="9" />
        <rect x="9.5" y="4" width="3" height="6" />
      </svg>
    )
  },
  {
    mode: 'vcenter',
    label: tr('Centrar en vertical'),
    icon: (
      <svg {...ICON}>
        <path d="M1.5 8 H14.5" />
        <rect x="3.5" y="3" width="3" height="10" />
        <rect x="9.5" y="5" width="3" height="6" />
      </svg>
    )
  },
  {
    mode: 'bottom',
    label: tr('Alinear abajo'),
    icon: (
      <svg {...ICON}>
        <path d="M1.5 14 H14.5" />
        <rect x="3.5" y="3" width="3" height="9" />
        <rect x="9.5" y="6" width="3" height="6" />
      </svg>
    )
  }
]

const DISTRIBUTE: { mode: DistributeMode; label: string; icon: ReactNode }[] = [
  {
    mode: 'horizontal',
    label: tr('Distribuir en horizontal'),
    icon: (
      <svg {...ICON}>
        <rect x="1.5" y="4" width="3" height="8" />
        <rect x="6.5" y="4" width="3" height="8" />
        <rect x="11.5" y="4" width="3" height="8" />
      </svg>
    )
  },
  {
    mode: 'vertical',
    label: tr('Distribuir en vertical'),
    icon: (
      <svg {...ICON}>
        <rect x="4" y="1.5" width="8" height="3" />
        <rect x="4" y="6.5" width="8" height="3" />
        <rect x="4" y="11.5" width="8" height="3" />
      </svg>
    )
  }
]

const ORDER: { mode: ZOrder; label: string; title: string }[] = [
  { mode: 'front', label: tr('Al frente'), title: tr('Traer al frente (Ctrl+Shift+↑)') },
  { mode: 'forward', label: tr('Adelante'), title: tr('Traer adelante (Ctrl+↑)') },
  { mode: 'backward', label: tr('Atrás'), title: tr('Enviar atrás (Ctrl+↓)') },
  { mode: 'back', label: tr('Al fondo'), title: tr('Enviar al fondo (Ctrl+Shift+↓)') }
]

/** Aplica los desplazamientos como un solo paso de deshacer. */
function applyMoves(moves: UnitMove[]): void {
  if (moves.length === 0) return
  record(() => {
    for (const m of moves) useDoc.getState().moveElements(m.ids, m.dx, m.dy)
  })
}

/** Agrupar, alinear, distribuir y orden Z de la selección. Sin selección no se muestra. */
export default function ArrangePanel() {
  const selection = useUi((s) => s.selection)
  const elements = useDoc((s) => s.doc.elements)
  if (selection.length === 0) return null
  const sel: Id[] = selection
  const units = selectionUnits(elements, sel).length
  const grouped = elements.some((e) => sel.includes(e.id) && e.group !== undefined)

  return (
    <section className="panel">
      <div className="panel-title">{tr('Organizar')}</div>
      <div className="btn-row">
        <button
          type="button"
          className="text-btn"
          title={tr('Agrupar (Ctrl+G)')}
          disabled={sel.length < 2}
          onClick={() => record(() => useDoc.getState().groupElements(sel))}
        >
          {tr('Agrupar')}
        </button>
        <button
          type="button"
          className="text-btn"
          title={tr('Desagrupar (Ctrl+Shift+G)')}
          disabled={!grouped}
          onClick={() => record(() => useDoc.getState().ungroupElements(sel))}
        >
          {tr('Desagrupar')}
        </button>
      </div>
      <div className="btn-row">
        {ALIGN.map((a) => (
          <button
            key={a.mode}
            type="button"
            className="icon-btn"
            title={a.label}
            aria-label={a.label}
            disabled={units < 2}
            onClick={() => applyMoves(alignMoves(useDoc.getState().doc.elements, sel, a.mode))}
          >
            {a.icon}
          </button>
        ))}
        {DISTRIBUTE.map((d) => (
          <button
            key={d.mode}
            type="button"
            className="icon-btn"
            title={d.label}
            aria-label={d.label}
            disabled={units < 3}
            onClick={() => applyMoves(distributeMoves(useDoc.getState().doc.elements, sel, d.mode))}
          >
            {d.icon}
          </button>
        ))}
      </div>
      <div className="btn-row">
        {ORDER.map((o) => (
          <button
            key={o.mode}
            type="button"
            className="text-btn"
            title={o.title}
            onClick={() => record(() => useDoc.getState().reorder(sel, o.mode))}
          >
            {o.label}
          </button>
        ))}
      </div>
    </section>
  )
}
