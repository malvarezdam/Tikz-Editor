import type { ArrowTip, Dash, Style } from '@/model/types'
import { LINE_WIDTHS } from '@/model/palette'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { useUi } from '@/store/ui'
import ColorField from './ColorField'
import { tr } from '../../../shared/i18n'

export const DASHES: { value: Dash; label: string }[] = [
  { value: 'solid', label: tr('Continua') },
  { value: 'dashed', label: tr('Discontinua') },
  { value: 'dotted', label: tr('Punteada') },
  { value: 'dashdot', label: tr('Punto y raya') }
]

const TIPS: { value: ArrowTip; label: string }[] = [
  { value: 'none', label: tr('Ninguna') },
  { value: 'to', label: 'Normal (->)' },
  { value: 'stealth', label: 'Stealth' },
  { value: 'latex', label: 'Latex' },
  { value: 'bar', label: tr('Barra') },
  { value: 'circle', label: tr('Círculo') }
]

/** Aplica `patch` al estilo de todos los seleccionados como un paso de deshacer. */
function applyStyle(patch: Partial<Style>, tag?: string): void {
  const ids = useUi.getState().selection
  record(() => {
    const doc = useDoc.getState()
    for (const id of ids) {
      doc.updateElement(id, (el) => {
        Object.assign(el.style, patch)
      })
    }
  }, tag)
}

export default function StylePanel() {
  const selection = useUi((s) => s.selection)
  // Los valores mostrados son los del primer seleccionado (en orden del documento).
  const first = useDoc((s) => s.doc.elements.find((e) => selection.includes(e.id) && e.type !== 'raw'))
  const hasShapes = useDoc((s) =>
    s.doc.elements.some((e) => selection.includes(e.id) && e.type !== 'text' && e.type !== 'raw')
  )
  // Puntas de flecha: solo si hay alguna línea, curva, conector, arco o función seleccionado.
  const hasPaths = useDoc((s) =>
    s.doc.elements.some(
      (e) =>
        selection.includes(e.id) &&
        (e.type === 'line' || e.type === 'curve' || e.type === 'connector' || e.type === 'arc' || e.type === 'func')
    )
  )
  // Una imagen no tiene texto propio.
  const hasText = useDoc((s) =>
    s.doc.elements.some((e) => selection.includes(e.id) && e.type !== 'image' && e.type !== 'raw')
  )
  if (!first) return null
  const st = first.style
  const isAxis = first.type === 'axis' || first.type === 'axis3d'
  const widthKnown = LINE_WIDTHS.some((w) => w.pt === st.lineWidth)

  return (
    <section className="panel">
      <div className="panel-title">{tr('Estilo')}</div>
      {hasShapes && (
        <>
          <ColorField
            label={isAxis ? tr('Líneas de los ejes') : first.type === 'image' ? tr('Marco') : tr('Trazo')}
            value={st.stroke}
            allowNone={first.type !== 'symbol'}
            onChange={(v, live) => applyStyle({ stroke: v }, live ? 'stroke' : undefined)}
          />
          <ColorField
            label={isAxis || first.type === 'image' ? tr('Fondo') : tr('Relleno')}
            value={st.fill}
            allowNone
            onChange={(v, live) => applyStyle({ fill: v }, live ? 'fill' : undefined)}
          />
          <div className="field-grid">
            <label className="field">
              <span>{tr('Grosor')}</span>
              <select value={String(st.lineWidth)} onChange={(e) => applyStyle({ lineWidth: Number(e.target.value) })}>
                {!widthKnown && <option value={String(st.lineWidth)}>{st.lineWidth} pt</option>}
                {LINE_WIDTHS.map((w) => (
                  <option key={w.name} value={String(w.pt)}>
                    {w.name} ({w.pt} pt)
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{tr('Línea')}</span>
              <select value={st.dash} onChange={(e) => applyStyle({ dash: e.target.value as Dash })}>
                {DASHES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      {hasPaths && (
        <div className="field-grid">
          <label className="field">
            <span>{tr('Punta inicial')}</span>
            <select value={st.arrowStart} onChange={(e) => applyStyle({ arrowStart: e.target.value as ArrowTip })}>
              {TIPS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{tr('Punta final')}</span>
            <select value={st.arrowEnd} onChange={(e) => applyStyle({ arrowEnd: e.target.value as ArrowTip })}>
              {TIPS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {hasText && (
        <ColorField
          label={tr('Color del texto')}
          value={st.textColor}
          allowNone={false}
          onChange={(v, live) => applyStyle({ textColor: v ?? '#000000' }, live ? 'textColor' : undefined)}
        />
      )}
      <label className="field field-wide">
        <span>
          {tr('Opacidad:')} {Math.round(st.opacity * 100)} %
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={st.opacity}
          onChange={(e) => applyStyle({ opacity: Number(e.target.value) }, 'opacity')}
        />
      </label>
    </section>
  )
}
