import type { ConnectorElement, Element, LabelSide, SymbolElement } from '@/model/types'
import { turn90 } from '@/canvas/keys'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { pinName, symbolDef } from '@/symbols/symbol'
import { tr } from '../../../shared/i18n'

function edit(id: string, recipe: (el: Element) => void): void {
  record(() => useDoc.getState().updateElement(id, recipe))
}

/** Botones propios de un símbolo. */
export default function SymbolPanel({ el }: { el: SymbolElement }) {
  const s = symbolDef(el)
  return (
    <div className="btn-row">
      <button type="button" className="text-btn" title={tr('Girar 90° (Ctrl+R)')} onClick={() => edit(el.id, turn90)}>
        {tr('Girar 90°')}
      </button>
      <button
        type="button"
        className="text-btn"
        onClick={() => edit(el.id, (d) => void (d.type === 'symbol' && (d.flip = !d.flip)))}
      >
        {tr('Reflejar')}
      </button>
      <button
        type="button"
        className="text-btn"
        disabled={el.w === s.w && el.h === s.h}
        onClick={() => edit(el.id, (d) => void (d.type === 'symbol' && Object.assign(d, { w: s.w, h: s.h })))}
      >
        {tr('Tamaño normal')}
      </button>
    </div>
  )
}

const SIDES: { value: LabelSide; label: string }[] = [
  { value: 'n', label: tr('Arriba') },
  { value: 's', label: tr('Abajo') },
  { value: 'w', label: tr('Izquierda') },
  { value: 'e', label: tr('Derecha') },
  { value: 'c', label: tr('Centro') }
]

/** Lado de la etiqueta; gira con el símbolo. */
export function SideField({ el }: { el: SymbolElement }) {
  return (
    <label className="field" title={tr('Contando el símbolo sin girar')}>
      <span>{tr('Lado')}</span>
      <select
        value={el.side}
        onChange={(e) => {
          const side = e.target.value as LabelSide
          edit(el.id, (d) => void (d.type === 'symbol' && (d.side = side)))
        }}
      >
        {SIDES.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Terminal al que llega cada extremo de un conector, si es un símbolo con varios. */
export function PinFields({ el }: { el: ConnectorElement }) {
  const elements = useDoc((s) => s.doc.elements)
  const ends = [
    { key: 'fromPin' as const, label: tr('Sale de'), id: el.from },
    { key: 'toPin' as const, label: tr('Llega a'), id: el.to }
  ]
  const fields = ends.flatMap(({ key, label, id }) => {
    const s = elements.find((e) => e.id === id)
    if (s?.type !== 'symbol') return []
    const pins = Object.keys(symbolDef(s).pins)
    if (pins.length < 2) return []
    return [
      <label key={key} className="field">
        <span>
          {label} {tr('(terminal)')}
        </span>
        <select
          value={pinName(s, el[key])}
          onChange={(e) => {
            const pin = e.target.value
            edit(el.id, (d) => void (d.type === 'connector' && (d[key] = pin)))
          }}
        >
          {pins.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
    ]
  })
  return fields.length > 0 ? <div className="field-grid">{fields}</div> : null
}
