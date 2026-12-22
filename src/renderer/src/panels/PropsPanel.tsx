import { useEffect } from 'react'
import type { ConnectorRoute, Element, FontSize, Id, TextAnchor } from '@/model/types'
import { geomFields, getGeom, setGeom, type GeomField } from '@/model/props'
import { isConnectable } from '@/model/geom'
import { typeName } from '@/model/labels'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { useUi } from '@/store/ui'
import Axis3DPanel from './Axis3DPanel'
import AxisPanel from './AxisPanel'
import FuncPanel from './FuncPanel'
import ImagePanel from './ImagePanel'
import NameField from './NameField'
import NumField from './NumField'
import SymbolPanel, { PinFields, SideField } from './SymbolPanel'
import { tr } from '../../../shared/i18n'

const LABELS: Record<GeomField, string> = {
  x: 'X (cm)',
  y: 'Y (cm)',
  w: tr('Ancho'),
  h: tr('Alto'),
  radius: tr('Radio esquinas'),
  r: tr('Radio'),
  start: tr('Ángulo inicial (°)'),
  end: tr('Ángulo final (°)'),
  step: tr('Paso'),
  size: tr('Tamaño (pt)'),
  rotate: tr('Giro (°)'),
  scaleX: tr('Escala X (cm/u)'),
  scaleY: tr('Escala Y (cm/u)'),
  samples: tr('Puntos')
}

export const FONT_SIZES: FontSize[] = [
  'tiny',
  'scriptsize',
  'footnotesize',
  'small',
  'normalsize',
  'large',
  'Large',
  'LARGE',
  'huge'
]

const ANCHORS: TextAnchor[] = [
  'center',
  'north',
  'south',
  'east',
  'west',
  'north east',
  'north west',
  'south east',
  'south west'
]

const ROUTES: { value: ConnectorRoute; label: string }[] = [
  { value: 'straight', label: tr('Recto (--)') },
  { value: 'hv', label: tr('Horizontal y vertical (-|)') },
  { value: 'vh', label: tr('Vertical y horizontal (|-)') },
  { value: 'bend left', label: tr('Curvo a la izquierda') },
  { value: 'bend right', label: tr('Curvo a la derecha') }
]

/** Cambia un elemento como un paso de deshacer; con `tag`, los cambios seguidos se agrupan. */
function edit(id: Id, recipe: (el: Element) => void, tag?: string): void {
  record(() => useDoc.getState().updateElement(id, recipe), tag)
}

type WithText = Extract<Element, { text: string }>

function hasText(el: Element): el is WithText {
  return 'text' in el
}

/** Un elemento de texto que se queda vacío al dejar de editarlo se borra (sería invisible). */
function removeIfEmptyText(id: Id): void {
  const el = useDoc.getState().doc.elements.find((x) => x.id === id)
  if (!el || el.type !== 'text' || el.text.trim() !== '') return
  record(() => useDoc.getState().removeElements([id]))
  const ui = useUi.getState()
  ui.select(ui.selection.filter((s) => s !== id))
}

export default function PropsPanel() {
  const selection = useUi((s) => s.selection)
  const el = useDoc((s) => (selection.length === 1 ? s.doc.elements.find((e) => e.id === selection[0]) : undefined))
  const elId = el?.id

  // Al cambiar de elemento o deseleccionar, se revisa el que se estaba editando.
  useEffect(() => {
    if (elId === undefined) return
    return () => removeIfEmptyText(elId)
  }, [elId])

  if (!el) {
    return (
      <section className="panel">
        <div className="panel-title">{tr('Propiedades')}</div>
        <p className="muted">
          {selection.length > 1
            ? tr('{0} elementos seleccionados.', selection.length)
            : tr('Elige una herramienta o un símbolo a la izquierda, o pulsa una figura para cambiarla.')}
        </p>
      </section>
    )
  }

  // key = id: al cambiar de elemento los campos se vuelven a crear (no arrastran texto a medio escribir).
  return (
    <section className="panel" key={el.id}>
      <div className="panel-title">{typeName(el)}</div>
      {el.type === 'func' && <FuncPanel el={el} />}
      {el.type === 'axis' && <AxisPanel el={el} />}
      {el.type === 'axis3d' && <Axis3DPanel el={el} />}
      {el.type === 'image' && <ImagePanel el={el} />}
      {el.type === 'symbol' && <SymbolPanel el={el} />}
      {el.type === 'connector' && <PinFields el={el} />}
      {el.type === 'raw' && (
        <>
          <p className="field-note">
            {tr('No se puede editar como figura:')} {el.reason}{' '}
            {tr('Se exporta tal cual; en el lienzo solo se ve su rótulo.')}
          </p>
          <label className="field field-wide">
            <span>{tr('Código')}</span>
            <textarea
              rows={8}
              wrap="off"
              spellCheck={false}
              value={el.code}
              onChange={(e) => {
                const code = e.target.value
                edit(
                  el.id,
                  (d) => {
                    if (d.type === 'raw') d.code = code
                  },
                  `code:${el.id}`
                )
              }}
            />
          </label>
        </>
      )}
      {geomFields(el).length > 0 && (
        <div className="field-grid">
          {geomFields(el).map((f) => (
            <NumField
              key={f}
              label={LABELS[f]}
              value={getGeom(el, f)}
              onChange={(v) => edit(el.id, (d) => setGeom(d, f, v), `geom:${el.id}:${f}`)}
            />
          ))}
        </div>
      )}
      {isConnectable(el) && <NameField id={el.id} value={el.name ?? ''} />}
      {el.type === 'line' && (
        <label className="field-check">
          <input
            type="checkbox"
            checked={el.closed}
            onChange={(e) => {
              const closed = e.target.checked
              edit(el.id, (d) => {
                if (d.type === 'line') d.closed = closed
              })
            }}
          />
          <span>{tr('Cerrada (polígono)')}</span>
        </label>
      )}
      {el.type === 'arc' && (
        <label className="field-check">
          <input
            type="checkbox"
            checked={el.sector}
            onChange={(e) => {
              const sector = e.target.checked
              edit(el.id, (d) => {
                if (d.type === 'arc') d.sector = sector
              })
            }}
          />
          <span>{tr('Sector (cerrado por el centro)')}</span>
        </label>
      )}
      {el.type === 'connector' && (
        <label className="field field-wide">
          <span>{tr('Recorrido')}</span>
          <select
            value={el.route}
            onChange={(e) => {
              const route = e.target.value as ConnectorRoute
              edit(el.id, (d) => {
                if (d.type === 'connector') d.route = route
              })
            }}
          >
            {ROUTES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {hasText(el) && (
        <>
          <label className="field field-wide">
            <span>
              {el.type === 'func' ? tr('Etiqueta al final') : el.type === 'symbol' ? tr('Etiqueta') : tr('Texto')}{' '}
              {tr('(fórmulas entre $...$)')}
            </span>
            <textarea
              id="prop-text"
              rows={2}
              value={el.text}
              onChange={(e) => {
                const text = e.target.value
                edit(
                  el.id,
                  (d) => {
                    if (hasText(d)) d.text = text
                  },
                  `text:${el.id}`
                )
              }}
            />
          </label>
          <div className="field-grid">
            <label className="field">
              <span>{tr('Tamaño de letra')}</span>
              <select
                value={el.fontSize}
                onChange={(e) => {
                  const size = e.target.value as FontSize
                  edit(el.id, (d) => {
                    if (hasText(d)) d.fontSize = size
                  })
                }}
              >
                {FONT_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            {el.type === 'symbol' && <SideField el={el} />}
            {el.type === 'text' && (
              <label className="field">
                <span>{tr('Anclaje')}</span>
                <select
                  value={el.anchor}
                  onChange={(e) => {
                    const anchor = e.target.value as TextAnchor
                    edit(el.id, (d) => {
                      if (d.type === 'text') d.anchor = anchor
                    })
                  }}
                >
                  {ANCHORS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </>
      )}
    </section>
  )
}
