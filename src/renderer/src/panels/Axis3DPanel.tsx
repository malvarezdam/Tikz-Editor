import { useState } from 'react'
import type { Axis3DElement, ColorMap, FontSize, LegendPos, Plot3 } from '@/model/types'
import { hasLegend } from '@/model/axis'
import { DIRS } from '@/model/axis3d'
import { COLORMAPS, mapColor } from '@/model/colormap'
import { makePlot3 } from '@/model/defaults'
import { fit3, usesMap } from '@/math/sample3d'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { checkTicks, LEGENDS } from './AxisPanel'
import { checkConst, num } from './checks'
import ExprField from './ExprField'
import NumField from './NumField'
import Plot3Panel from './Plot3Panel'
import { FONT_SIZES } from './PropsPanel'
import { tr } from '../../../shared/i18n'

const LINES: { value: Axis3DElement['lines']; label: string }[] = [
  { value: 'box', label: tr('Cubo') },
  { value: 'middle', label: tr('Cruzados en el origen') },
  { value: 'none', label: tr('Sin ejes') }
]
/** Vistas de un clic: giro y altura. */
const VIEWS: { label: string; az: number; el: number }[] = [
  { label: 'Normal', az: 25, el: 30 },
  { label: tr('Isométrica'), az: 45, el: 35 },
  { label: tr('De frente'), az: 0, el: 0 },
  { label: tr('De lado'), az: 90, el: 0 },
  { label: tr('Desde arriba'), az: 0, el: 90 }
]
const KINDS: Record<Plot3['kind'], string> = { surf: 'z(x,y)', curve: tr('Curva'), data: tr('Puntos') }

function plotName(p: Plot3): string {
  if (p.legend.trim() !== '') return p.legend
  if (p.kind === 'data') return `${p.points.length} puntos`
  return p.kind === 'surf' ? p.exprZ : `(${p.exprX}, ${p.exprY}, ${p.exprZ})`
}

/** Gráficos, vista, límites y aspecto de unos ejes 3D. */
export default function Axis3DPanel({ el }: { el: Axis3DElement }) {
  const [active, setActive] = useState<string | null>(el.plots[0]?.id ?? null)
  const plot = el.plots.find((p) => p.id === active)
  const n = el.plots.length
  const fit = fit3(el)

  function edit(recipe: (d: Axis3DElement) => void, tag?: string): void {
    record(
      () =>
        useDoc.getState().updateElement(el.id, (d) => {
          if (d.type === 'axis3d') recipe(d)
        }),
      tag && `axis3d:${el.id}:${tag}`
    )
  }
  function add(p: Plot3): void {
    edit((d) => void d.plots.push(p))
    setActive(p.id)
  }
  function remove(id: string): void {
    edit((d) => void (d.plots = d.plots.filter((p) => p.id !== id)))
    if (id === active) setActive(el.plots.find((p) => p.id !== id)?.id ?? null)
  }

  const select = <T extends string>(
    label: string,
    value: T,
    options: { value: T; label: string }[],
    onChange: (v: T) => void
  ) => (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
  const textField = (k: 'title' | 'xLabel' | 'yLabel' | 'zLabel', label: string) => (
    <label key={k} className="field">
      <span>{label}</span>
      <input
        type="text"
        value={el[k]}
        onChange={(e) => {
          const s = e.target.value
          edit((d) => void (d[k] = s), k)
        }}
      />
    </label>
  )
  const limit = (k: `${'x' | 'y' | 'z'}${'Min' | 'Max'}`, label: string) => {
    const min = k.endsWith('Min')
    const other = num(el[`${k[0]}${min ? 'Max' : 'Min'}` as typeof k], min ? Infinity : -Infinity)
    return (
      <ExprField
        key={k}
        label={label}
        value={el[k]}
        check={checkConst(
          (v) => (min ? v < other : v > other),
          min ? tr('Debe ser menor que el máximo.') : tr('Debe ser mayor que el mínimo.')
        )}
        onChange={(s) => edit((d) => void (d[k] = s), k)}
      />
    )
  }
  const check = (k: 'grid' | 'colorbar', label: string) => (
    <label className="field-check">
      <input
        type="checkbox"
        checked={el[k]}
        onChange={(e) => {
          const on = e.target.checked
          edit((d) => void (d[k] = on))
        }}
      />
      <span>{label}</span>
    </label>
  )

  return (
    <>
      <div className="plot-list">
        {el.plots.map((p) => (
          <div key={p.id} className={'plot-row' + (p.id === active ? ' active' : '')}>
            <button type="button" className="plot-pick" onClick={() => setActive(p.id === active ? null : p.id)}>
              <span
                className="plot-color"
                style={{ background: p.style.fill ?? p.style.stroke ?? mapColor(el.colormap, 0.5) }}
              />
              <span className="plot-kind">{KINDS[p.kind]}</span>
              <span className="plot-name">{plotName(p)}</span>
            </button>
            <button type="button" className="plot-del" title={tr('Quitar este gráfico')} onClick={() => remove(p.id)}>
              ×
            </button>
          </div>
        ))}
        <div className="plot-add">
          <button type="button" onClick={() => add(makePlot3('surf', n))}>
            {tr('+ Superficie')}
          </button>
          <button type="button" onClick={() => add(makePlot3('curve', n))}>
            {tr('+ Curva')}
          </button>
          <button type="button" onClick={() => add(makePlot3('data', n))}>
            {tr('+ Puntos')}
          </button>
        </div>
      </div>
      {plot && (
        <Plot3Panel
          key={plot.id}
          axis={el}
          plot={plot}
          edit={(recipe, tag) =>
            edit(
              (d) => {
                const p = d.plots.find((x) => x.id === plot.id)
                if (p) recipe(p)
              },
              tag && `${plot.id}:${tag}`
            )
          }
        />
      )}
      <div className="panel-title sub">{tr('Vista')}</div>
      <div className="field-grid">
        <NumField label={tr('Giro (°)')} value={el.az} onChange={(v) => edit((d) => void (d.az = v), 'az')} />
        <NumField
          label={tr('Altura (°, -90 a 90)')}
          value={el.el}
          onChange={(v) => edit((d) => void (d.el = Math.min(Math.max(v, -90), 90)), 'el')}
        />
      </div>
      <div className="plot-add">
        {VIEWS.map((v) => (
          <button key={v.label} type="button" onClick={() => edit((d) => void ([d.az, d.el] = [v.az, v.el]))}>
            {v.label}
          </button>
        ))}
      </div>
      <p className="field-note">{tr('Arrastra el círculo azul de encima, o los ejes con Alt, para girar la vista.')}</p>
      <div className="panel-title sub">{tr('Límites y aspecto')}</div>
      <div className="field-grid">
        {DIRS.map((k) => [limit(`${k}Min`, tr('{0} mínimo', k)), limit(`${k}Max`, tr('{0} máximo', k))])}
      </div>
      {fit && (
        <button type="button" className="fit-btn" onClick={() => edit((d) => void Object.assign(d, fit))}>
          {tr('Ajustar límites a los gráficos')}
        </button>
      )}
      <div className="field-grid">
        {usesMap(el) &&
          select(
            tr('Mapa de colores'),
            el.colormap,
            (Object.keys(COLORMAPS) as ColorMap[]).map((m) => ({ value: m, label: COLORMAPS[m].label })),
            (v) => edit((d) => void (d.colormap = v))
          )}
        {select(tr('Ejes'), el.lines, LINES, (v) => edit((d) => void (d.lines = v)))}
        {DIRS.map((k) => textField(`${k}Label`, tr('Etiqueta {0}', k)))}
        {textField('title', tr('Título'))}
        {select<FontSize>(
          tr('Tamaño de letra'),
          el.fontSize,
          FONT_SIZES.map((s) => ({ value: s, label: s })),
          (v) => edit((d) => void (d.fontSize = v))
        )}
        {DIRS.map((k) => (
          <ExprField
            key={k}
            label={tr('Marcas en {0}', k)}
            value={el[`${k}Ticks`]}
            placeholder={tr('automáticas')}
            check={checkTicks}
            onChange={(s) => edit((d) => void (d[`${k}Ticks`] = s), `${k}Ticks`)}
          />
        ))}
        {hasLegend(el) &&
          select<LegendPos>(tr('Leyenda'), el.legendPos, LEGENDS, (v) => edit((d) => void (d.legendPos = v)))}
      </div>
      {el.lines !== 'none' && check('grid', tr('Rejilla'))}
      {usesMap(el) && check('colorbar', tr('Escala de colores'))}
    </>
  )
}
