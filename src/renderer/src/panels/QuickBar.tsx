import { Fragment, type ReactNode } from 'react'
import type { Command } from '../../../shared/api'
import { run } from '@/io/commands'
import { useHistory } from '@/store/history'
import { tr } from '../../../shared/i18n'

const ICON = {
  width: 17,
  height: 17,
  viewBox: '0 0 18 18',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

const GROUPS: { cmd: Command; label: string; icon: ReactNode }[][] = [
  [
    { cmd: 'new', label: tr('Nuevo (Ctrl+N)'), icon: <path d="M4 2 H10.5 L14 5.5 V16 H4 Z M10.5 2 V5.5 H14" /> },
    {
      cmd: 'open',
      label: tr('Abrir (Ctrl+O)'),
      icon: <path d="M2 14.5 V4 H7 L8.5 6 H15 V8 M2 14.5 L4.5 8 H17 L14.5 14.5 Z" />
    },
    {
      cmd: 'save',
      label: tr('Guardar (Ctrl+S)'),
      icon: <path d="M3 3 H12.5 L15 5.5 V15 H3 Z M6 3 V7 H11.5 V3 M5.5 15 V10.5 H12.5 V15" />
    }
  ],
  [
    {
      cmd: 'undo',
      label: tr('Deshacer (Ctrl+Z)'),
      icon: <path d="M6.5 3.5 L3 7 L6.5 10.5 M3 7 H11 A4 4 0 0 1 11 15 H7" />
    },
    {
      cmd: 'redo',
      label: tr('Rehacer (Ctrl+Y)'),
      icon: <path d="M11.5 3.5 L15 7 L11.5 10.5 M15 7 H7 A4 4 0 0 0 7 15 H11" />
    }
  ],
  [
    {
      cmd: 'fit',
      label: tr('Ver todo el dibujo (Ctrl+0)'),
      icon: <path d="M2.5 6 V2.5 H6 M12 2.5 H15.5 V6 M15.5 12 V15.5 H12 M6 15.5 H2.5 V12 M6 6.5 H12 V11.5 H6 Z" />
    }
  ],
  [
    {
      cmd: 'exportTex',
      label: tr('Exportar a LaTeX (Ctrl+E)'),
      icon: <path d="M9 11 V2.5 M5.5 6 L9 2.5 L12.5 6 M3 10.5 V15.5 H15 V10.5" />
    },
    {
      cmd: 'settings',
      label: tr('Preferencias (Ctrl+,)'),
      icon: <path d="M2.5 5.5 H9 M13 5.5 H15.5 M2.5 12.5 H5 M9 12.5 H15.5 M11 3.5 V7.5 M7 10.5 V14.5" />
    },
    { cmd: 'help', label: tr('Atajos de teclado (F1)'), icon: <path d="M6 6.5 A3 3 0 1 1 9 9.5 V11 M9 14 V14.2" /> }
  ]
]

/** Botones de lo más usado del menú. */
export default function QuickBar() {
  const past = useHistory((s) => s.past.length > 0)
  const future = useHistory((s) => s.future.length > 0)
  return (
    <div className="quickbar">
      {GROUPS.map((g, i) => (
        <Fragment key={i}>
          {i > 0 && <i />}
          {g.map((b) => (
            <button
              key={b.cmd}
              type="button"
              title={b.label}
              aria-label={b.label}
              disabled={(b.cmd === 'undo' && !past) || (b.cmd === 'redo' && !future)}
              // Sin quitar el foco: Deshacer debe seguir actuando donde se estaba.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(b.cmd)}
            >
              <svg {...ICON}>{b.icon}</svg>
            </button>
          ))}
        </Fragment>
      ))}
    </div>
  )
}
