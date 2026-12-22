import { create } from 'zustand'
import type { Id } from '@/model/types'
import { type Viewport, zoomAt as zoomViewport } from '@/canvas/viewport'

export type Tool =
  | 'select'
  | 'rect'
  | 'ellipse'
  | 'text'
  | 'line'
  | 'curve'
  | 'connector'
  | 'arc'
  | 'dot'
  | 'grid'
  | 'func'
  | 'axis'
  | 'axis3d'
  | 'symbol'

/** Ventanas interiores: importar código, exportar como PNG, preferencias y atajos. */
export type DialogName = 'import' | 'png' | 'settings' | 'help'

export const INITIAL_VIEWPORT: Viewport = { panX: 0, panY: 0, zoom: 1 }

/** Partes de la ventana que se pueden plegar. Se recuerdan de una vez para otra. */
interface Layout {
  /** Galería de símbolos, junto a las herramientas. */
  gallery: boolean
  code: boolean
}

function loadLayout(): Layout {
  try {
    const v = JSON.parse(localStorage.getItem('layout') ?? '{}') as Partial<Layout>
    return { gallery: v.gallery === true, code: v.code !== false }
  } catch {
    return { gallery: false, code: true }
  }
}

interface UiState {
  tool: Tool
  /** Símbolo que pone la herramienta 'symbol'. */
  symbol: string
  pickSymbol: (id: string) => void
  layout: Layout
  toggle: (part: keyof Layout) => void
  selection: Id[]
  viewport: Viewport
  /** Ventana interior abierta. */
  dialog: DialogName | null
  setDialog: (dialog: DialogName | null) => void
  setTool: (tool: Tool) => void
  select: (ids: Id[]) => void
  clearSelection: () => void
  setViewport: (v: Partial<Viewport>) => void
  zoomAt: (sx: number, sy: number, factor: number) => void
  panBy: (dx: number, dy: number) => void
}

export const useUi = create<UiState>()((set) => ({
  tool: 'select',
  symbol: 'resistencia',
  pickSymbol: (symbol) => set({ symbol, tool: 'symbol' }),
  layout: loadLayout(),
  toggle: (part) =>
    set((s) => {
      const layout = { ...s.layout, [part]: !s.layout[part] }
      try {
        localStorage.setItem('layout', JSON.stringify(layout))
      } catch {
        // Sin almacenamiento, vale hasta cerrar.
      }
      return { layout }
    }),
  selection: [],
  viewport: { ...INITIAL_VIEWPORT },
  dialog: null,
  setDialog: (dialog) => set({ dialog }),
  setTool: (tool) => set({ tool }),
  select: (ids) => set({ selection: [...ids] }),
  clearSelection: () => set({ selection: [] }),
  setViewport: (v) => set((s) => ({ viewport: { ...s.viewport, ...v } })),
  zoomAt: (sx, sy, factor) => set((s) => ({ viewport: zoomViewport(s.viewport, sx, sy, factor) })),
  panBy: (dx, dy) =>
    set((s) => ({ viewport: { ...s.viewport, panX: s.viewport.panX + dx, panY: s.viewport.panY + dy } }))
}))
