import { useMemo, useState } from 'react'
import { SYMBOL_MIME } from '@/canvas/Canvas'
import SymbolView from '@/canvas/shapes/SymbolView'
import { shapeProps } from '@/canvas/ElementView'
import { PX_PER_CM } from '@/canvas/viewport'
import { makeSymbol } from '@/model/defaults'
import { findSymbols, SYMBOL_GROUPS, type SymbolDef } from '@/symbols/library'
import { useUi } from '@/store/ui'
import { tr } from '../../../shared/i18n'

const W = 84
const H = 46

function Thumb({ s }: { s: SymbolDef }) {
  const el = useMemo(() => makeSymbol({ x: 0, y: 0 }, s.id), [s])
  const zoom = Math.min(W / (s.w * PX_PER_CM), H / (s.h * PX_PER_CM), 1.1)
  return (
    <svg width={W} height={H + 4} overflow="visible" aria-hidden>
      <SymbolView
        el={el}
        viewport={{ panX: W / 2, panY: H / 2 + 2, zoom }}
        paint={{ ...shapeProps(el.style, zoom), strokeWidth: 1.1 }}
      />
    </svg>
  )
}

/** Galería de símbolos: se elige uno y se pulsa en el lienzo, o se arrastra hasta él. */
export default function Gallery() {
  const [query, setQuery] = useState('')
  const tool = useUi((s) => s.tool)
  const symbol = useUi((s) => s.symbol)
  const [cat, setCat] = useState(SYMBOL_GROUPS[0].id)
  const searching = query.trim() !== ''
  // Al buscar se mira en todas las categorías.
  const groups = useMemo(
    () => (searching ? findSymbols(query) : SYMBOL_GROUPS.filter((g) => g.id === cat)),
    [query, searching, cat]
  )
  return (
    <aside className="gallery" aria-label={tr('Símbolos')}>
      <div className="gallery-head">
        <input
          type="search"
          placeholder={tr('Buscar: diodo, NAND, motor…')}
          aria-label={tr('Buscar un símbolo')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="gallery-cats">
          {SYMBOL_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={!searching && cat === g.id}
              onClick={() => {
                setCat(g.id)
                setQuery('')
              }}
            >
              {tr(g.name)}
            </button>
          ))}
        </div>
        <p className="field-note" style={{ margin: 0 }}>
          {tool === 'symbol'
            ? tr('Pulsa en el lienzo para ponerlo. Con Mayús pones varios.')
            : tr('Elige uno o arrástralo al lienzo. Únelos con el conector (A).')}
        </p>
      </div>
      <div className="gallery-list">
        {groups.length === 0 && <p className="muted">{tr('No hay ningún símbolo con ese nombre.')}</p>}
        {groups.map((g) => (
          <section key={g.id}>
            {searching && <h3>{tr(g.name)}</h3>}
            <div className="gallery-grid">
              {g.items.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={'symbol-btn' + (tool === 'symbol' && symbol === s.id ? ' active' : '')}
                  title={tr(s.name)}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(SYMBOL_MIME, s.id)
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => useUi.getState().pickSymbol(s.id)}
                >
                  <Thumb s={s} />
                  {tr(s.name)}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </aside>
  )
}
