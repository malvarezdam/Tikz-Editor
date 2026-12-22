import { useEffect, type ReactNode } from 'react'
import { insertImageFiles } from '@/io/commands'
import { useUi, type Tool } from '@/store/ui'
import { tr } from '../../../shared/i18n'

interface ToolDef {
  tool: Tool
  label: string
  key: string
  icon: ReactNode
}

const ICON = {
  width: 20,
  height: 20,
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5
}

export const TOOLS: ToolDef[] = [
  {
    tool: 'select',
    label: tr('Seleccionar'),
    key: 'v',
    icon: (
      <svg {...ICON}>
        <path d="M5 3 L5 16 L8.5 12.5 L11 17.5 L13 16.5 L10.5 11.5 L15 11.5 Z" strokeLinejoin="round" />
      </svg>
    )
  },
  {
    tool: 'rect',
    label: tr('Rectángulo'),
    key: 'r',
    icon: (
      <svg {...ICON}>
        <rect x="3" y="5" width="14" height="10" rx="1" />
      </svg>
    )
  },
  {
    tool: 'ellipse',
    label: tr('Elipse'),
    key: 'e',
    icon: (
      <svg {...ICON}>
        <ellipse cx="10" cy="10" rx="7" ry="5" />
      </svg>
    )
  },
  {
    tool: 'text',
    label: tr('Texto'),
    key: 't',
    icon: (
      <svg {...ICON}>
        <path d="M4 5 L16 5 M10 5 L10 16 M7.5 16 L12.5 16" strokeLinecap="round" />
      </svg>
    )
  },
  {
    tool: 'line',
    label: tr('Línea / polígono'),
    key: 'l',
    icon: (
      <svg {...ICON}>
        <path d="M3 15 L8 6 L13 12 L17 4" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    )
  },
  {
    tool: 'curve',
    label: tr('Curva'),
    key: 'c',
    icon: (
      <svg {...ICON}>
        <path d="M3 15 C6 2, 14 18, 17 5" strokeLinecap="round" />
      </svg>
    )
  },
  {
    tool: 'connector',
    label: tr('Conector entre figuras'),
    key: 'a',
    icon: (
      <svg {...ICON}>
        <rect x="2" y="3" width="6" height="5" rx="1" />
        <rect x="12" y="12" width="6" height="5" rx="1" />
        <path d="M5 8 L5 14.5 L11 14.5 M9 12.5 L11 14.5 L9 16.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    )
  },
  {
    tool: 'arc',
    label: tr('Arco'),
    key: 'o',
    icon: (
      <svg {...ICON}>
        <path d="M4 16 A12 12 0 0 1 16 4" strokeLinecap="round" />
        <path d="M4 16 L9 16" strokeDasharray="1.5 1.5" />
      </svg>
    )
  },
  {
    tool: 'dot',
    label: tr('Punto'),
    key: 'p',
    icon: (
      <svg {...ICON}>
        <circle cx="8" cy="12" r="2.5" fill="currentColor" />
        <path d="M11 8 L15 4" strokeLinecap="round" />
      </svg>
    )
  },
  {
    tool: 'grid',
    label: tr('Rejilla'),
    key: 'g',
    icon: (
      <svg {...ICON} strokeWidth={1}>
        <path d="M3 3 H17 V17 H3 Z M3 8 H17 M3 12.5 H17 M8 3 V17 M12.5 3 V17" />
      </svg>
    )
  },
  {
    tool: 'func',
    label: tr('Función'),
    key: 'f',
    icon: (
      <svg {...ICON}>
        <path d="M2 10 H18 M10 2 V18" strokeWidth={0.8} />
        <path d="M2.5 10 C5 18, 7.5 18, 10 10 S15 2, 17.5 10" strokeLinecap="round" />
      </svg>
    )
  },
  {
    tool: 'axis',
    label: tr('Ejes y gráficos'),
    key: 'x',
    icon: (
      <svg {...ICON}>
        <path d="M3 3 V17 H17 M3 12.5 H4.5 M3 8 H4.5 M8 17 V15.5 M12.5 17 V15.5" strokeWidth={1.2} />
        <path d="M5 14 L8.5 9 L12 11.5 L16.5 4.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    )
  },
  {
    tool: 'axis3d',
    label: tr('Ejes y gráficos 3D'),
    key: 'z',
    icon: (
      <svg {...ICON}>
        <path d="M8 3 V12 L2.5 17 M8 12 H18" strokeWidth={1.2} strokeLinecap="round" />
        <path d="M6 14.5 C8 8, 11 8, 12 10 S15 12, 17 6 M6 14.5 H13 L17 11" strokeLinejoin="round" />
      </svg>
    )
  }
]

/** Cómo se reparten en la barra. */
const GROUPS: { title: string; tools: Tool[] }[] = [
  { title: tr('Figuras'), tools: ['rect', 'ellipse', 'line', 'curve', 'arc', 'dot'] },
  { title: tr('Texto y unión'), tools: ['connector', 'text'] },
  { title: tr('Gráficos'), tools: ['func', 'axis', 'axis3d', 'grid'] }
]

export default function Toolbar() {
  const gallery = useUi((s) => s.layout.gallery)
  const tool = useUi((s) => s.tool)
  const setTool = useUi((s) => s.setTool)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return
      if (e.key === 'Escape') {
        useUi.getState().setTool('select')
        return
      }
      if (e.key.toLowerCase() === 'i') {
        insertImageFiles()
        return
      }
      if (e.key.toLowerCase() === 's') {
        useUi.getState().toggle('gallery')
        return
      }
      const match = TOOLS.find((item) => item.key === e.key.toLowerCase())
      if (match) {
        useUi.getState().setTool(match.tool)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const button = (t: ToolDef) => (
    <button
      key={t.tool}
      type="button"
      className={'tool-btn' + (tool === t.tool ? ' active' : '') + (t.tool === 'select' ? ' wide' : '')}
      title={`${t.label} (${t.key.toUpperCase()})`}
      aria-label={t.label}
      onClick={() => setTool(t.tool)}
    >
      {t.icon}
    </button>
  )

  return (
    <>
      {button(TOOLS[0])}
      {GROUPS.map((g) => (
        <div key={g.title} className="tool-group" role="group" aria-label={g.title}>
          <span>{g.title}</span>
          {g.tools.map((id) => button(TOOLS.find((t) => t.tool === id)!))}
          {g.tools.includes('text') && (
            <button
              type="button"
              className="tool-btn"
              title={tr('Insertar imagen (I)')}
              aria-label={tr('Insertar imagen')}
              onClick={insertImageFiles}
            >
              <svg {...ICON}>
                <rect x="2.5" y="4" width="15" height="12" rx="1.5" />
                <circle cx="7" cy="8" r="1.3" />
                <path d="M3 14.5 L8 10.5 L10.5 12.5 L13.5 9 L17.5 13" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        className={'tool-btn tall' + (gallery ? ' active' : '')}
        title={tr('Símbolos: circuitos, puertas lógicas, máquinas… (S)')}
        aria-label={tr('Símbolos')}
        aria-expanded={gallery}
        onClick={() => useUi.getState().toggle('gallery')}
      >
        <svg {...ICON} width={34} viewBox="0 0 34 20">
          <path d="M1 10 H7 L8.5 6 L11.5 14 L14.5 6 L16 10 H19" strokeLinejoin="round" />
          <path d="M20 4.5 V15.5 H24 A5.5 5.5 0 0 0 24 4.5 Z M29.5 10 H33" />
        </svg>
        {tr('Símbolos')}
      </button>
    </>
  )
}
