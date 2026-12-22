import { Fragment, useState } from 'react'
import type { AxisElement, FontSize, LegendPos, Plot } from '@/model/types'
import { hasLegend, NO_TICKS, parseTicks } from '@/model/axis'
import { makeBars, makeBetween, makePlot } from '@/model/defaults'
import { barPlots, canBound, fitLimits, setBarDir, setLog, setPolar, showAll, withoutPlot } from '@/model/plots'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { checkConst, num } from './checks'
import ExprField from './ExprField'
import NumField from './NumField'
import PlotPanel from './PlotPanel'
import { FONT_SIZES } from './PropsPanel'
import { tr } from '../../../shared/i18n'

const SCALES = [
  { value: 'linear', label: tr('Lineal') },
  { value: 'log', label: tr('Logarítmica') }
]

const LINES: { value: AxisElement['lines']; label: string }[] = [
  { value: 'box', label: tr('Caja') },
  { value: 'left', label: tr('Izquierda y abajo') },
  { value: 'middle', label: tr('Cruzados en el origen') }
]

export const LEGENDS: { value: LegendPos; label: string }[] = [
  { value: 'north east', label: tr('Arriba a la derecha') },
  { value: 'north west', label: tr('Arriba a la izquierda') },
  { value: 'south east', label: tr('Abajo a la derecha') },
  { value: 'south west', label: tr('Abajo a la izquierda') },
  { value: 'outer north east', label: tr('Fuera, a la derecha') }
]

const KINDS: Record<Plot['kind'], string> = { y: 'f(x)', param: '(x, y)', data: tr('Datos'), between: tr('Área') }

function plotName(p: Plot): string {
  if (p.legend.trim() !== '') return p.legend
  if (p.kind === 'between') return tr('relleno entre curvas')
  if (p.bar) return `${p.points.length} barras`
  if (p.kind === 'data') return `${p.points.length} puntos`
  return p.kind === 'param' ? `(${p.exprX}, ${p.exprY})` : p.exprY
}

/** Lista de marcas: vacío, "no" o números separados por comas. */
export function checkTicks(text: string): string | null {
  return text === '' || text === NO_TICKS || parseTicks(text)
    ? null
    : tr('Escribe números separados por comas, o «no».')
}

type TextKey = 'title' | 'xLabel' | 'yLabel' | 'xNames' | 'yNames'
type LimitKey = 'xMin' | 'xMax' | 'yMin' | 'yMax'

/** Gráficos, límites, etiquetas y aspecto de unos ejes. */
export default function AxisPanel({ el }: { el: AxisElement }) {
  const [active, setActive] = useState<string | null>(el.plots[0]?.id ?? null)
  const plot = el.plots.find((p) => p.id === active)

  function edit(recipe: (d: AxisElement) => void, tag?: string): void {
    record(
      () =>
        useDoc.getState().updateElement(el.id, (d) => {
          if (d.type === 'axis') recipe(d)
        }),
      tag && `axis:${el.id}:${tag}`
    )
  }

  const n = el.plots.length
  const bars = barPlots(el)
  const bounds = el.plots.filter(canBound)

  function add(p: Plot): void {
    edit((d) => void d.plots.push(p))
    setActive(p.id)
  }

  /** Las primeras barras ajustan los límites para que se vean enteras; las siguientes copian las posiciones. */
  function addBars(): void {
    const p = makeBars(n)
    const like = bars[bars.length - 1]
    if (like)
      p.points = like.points.map((q, i) =>
        el.barDir === 'y' ? { x: q.x, y: (i % 3) + 1 } : { x: (i % 3) + 1, y: q.y }
      )
    else if (el.barDir === 'x') p.points = p.points.map((q) => ({ x: q.y, y: q.x }))
    edit((d) => {
      d.plots.push(p)
      if (!like) Object.assign(d, fitLimits(d))
    })
    setActive(p.id)
  }

  /** Relleno de la curva elegida (o la última) hasta la siguiente, o hasta el eje. */
  function addBetween(): void {
    const a = bounds.find((p) => p.id === active) ?? bounds[bounds.length - 1]
    const b = bounds.find((p) => p !== a)
    add(makeBetween(a.id, b?.id ?? '', el.plots.indexOf(a)))
  }

  function remove(id: string): void {
    edit((d) => void (d.plots = withoutPlot(d.plots, id)))
    if (id === active) setActive(el.plots.find((p) => p.id !== id)?.id ?? null)
  }

  const limit = (k: LimitKey, label: string, other: LimitKey) => {
    const min = k.endsWith('Min')
    const o = el.polar ? 0 : num(el[other], min ? Infinity : -Infinity)
    const log = !el.polar && (k[0] === 'x' ? el.xLog : el.yLog)
    return (
      <ExprField
        label={label}
        value={el[k]}
        check={checkConst(
          (n) => (min ? n < o : n > o) && (!log || n > 0),
          el.polar
            ? tr('Debe ser mayor que 0.')
            : (min ? tr('Debe ser menor que el máximo') : tr('Debe ser mayor que el mínimo')) +
                (log ? tr(' y mayor que 0.') : '.')
        )}
        onChange={(s) => edit((d) => void (d[k] = s), k)}
      />
    )
  }
  const textField = (k: TextKey, label: string, placeholder?: string) => (
    <label className="field">
      <span>{label}</span>
      <input
        type="text"
        value={el[k]}
        placeholder={placeholder}
        onChange={(e) => {
          const s = e.target.value
          edit((d) => void (d[k] = s), k)
        }}
      />
    </label>
  )
  const fit = fitLimits(el)
  const select = (
    label: string,
    value: string,
    options: { value: string; label: string }[],
    onChange: (v: string) => void,
    blocked?: string
  ) => (
    <label className="field" title={blocked}>
      <span>{label}</span>
      <select value={value} disabled={blocked !== undefined} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <>
      <div className="plot-list">
        {el.plots.map((p) => (
          <div key={p.id} className={'plot-row' + (p.id === active ? ' active' : '')}>
            <button type="button" className="plot-pick" onClick={() => setActive(p.id === active ? null : p.id)}>
              <span className="plot-color" style={{ background: p.style.stroke ?? p.style.fill ?? 'transparent' }} />
              <span className="plot-kind">{KINDS[p.kind]}</span>
              <span className="plot-name">{plotName(p)}</span>
            </button>
            <button type="button" className="plot-del" title={tr('Quitar este gráfico')} onClick={() => remove(p.id)}>
              ×
            </button>
          </div>
        ))}
        <div className="plot-add">
          <button type="button" onClick={() => add(makePlot('y', n))}>
            {tr('+ Función')}
          </button>
          <button type="button" onClick={() => add(makePlot('data', n))}>
            {tr('+ Datos')}
          </button>
          {!el.polar && (
            <>
              <button type="button" onClick={addBars}>
                {tr('+ Barras')}
              </button>
              <button
                type="button"
                disabled={bounds.length === 0}
                title={tr('Rellena entre dos curvas, o entre una curva y el eje')}
                onClick={addBetween}
              >
                {tr('+ Relleno')}
              </button>
            </>
          )}
        </div>
      </div>
      {plot && (
        <PlotPanel
          key={plot.id}
          axis={el}
          plot={plot}
          editAxis={edit}
          nameOf={plotName}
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
      <div className="panel-title sub">{tr('Límites y aspecto')}</div>
      <div className="field-grid">
        {select(
          tr('Ejes'),
          el.polar ? 'polar' : 'xy',
          [
            { value: 'xy', label: tr('Cartesianos') },
            { value: 'polar', label: tr('Polares') }
          ],
          (v) => edit((d) => setPolar(d, v === 'polar')),
          bars.length > 0 || el.plots.some((p) => p.kind === 'between')
            ? tr('Las barras y los rellenos entre curvas necesitan ejes cartesianos.')
            : undefined
        )}
        {el.polar ? (
          limit('yMax', tr('Radio máximo'), 'yMin')
        ) : (
          <>
            <span />
            {limit('xMin', tr('x mínimo'), 'xMax')}
            {limit('xMax', tr('x máximo'), 'xMin')}
            {limit('yMin', tr('y mínimo'), 'yMax')}
            {limit('yMax', tr('y máximo'), 'yMin')}
            {(['x', 'y'] as const).map((a) => (
              <Fragment key={a}>
                {select(tr('Escala {0}', a), (a === 'x' ? el.xLog : el.yLog) ? 'log' : 'linear', SCALES, (v) =>
                  edit((d) => setLog(d, a, v === 'log'))
                )}
              </Fragment>
            ))}
          </>
        )}
      </div>
      {fit && (
        <button type="button" className="fit-btn" onClick={() => edit((d) => void Object.assign(d, fit))}>
          {tr('Ajustar límites a los datos')}
        </button>
      )}
      {bars.length > 0 && (
        <div className="field-grid">
          {select(
            tr('Barras'),
            el.barDir,
            [
              { value: 'y', label: tr('Verticales') },
              { value: 'x', label: tr('Horizontales') }
            ],
            (v) => edit((d) => setBarDir(d, v as 'x' | 'y'))
          )}
          {select(
            tr('Varias series'),
            el.barStack ? 'stack' : 'group',
            [
              { value: 'group', label: tr('Una al lado de otra') },
              { value: 'stack', label: tr('Apiladas') }
            ],
            (v) =>
              edit((d) => {
                d.barStack = v === 'stack'
                showAll(d)
              })
          )}
          <NumField
            label={tr('Ancho de barra (cm, 0 = auto)')}
            value={el.barWidth}
            onChange={(v) => edit((d) => void (d.barWidth = Math.min(Math.max(v, 0), 100)), 'barWidth')}
          />
        </div>
      )}
      <div className="field-grid">
        {textField('xLabel', tr('Etiqueta x'))}
        {textField('yLabel', tr('Etiqueta y'))}
        {textField('title', tr('Título'))}
        <label className="field">
          <span>{tr('Tamaño de letra')}</span>
          <select
            value={el.fontSize}
            onChange={(e) => {
              const size = e.target.value as FontSize
              edit((d) => void (d.fontSize = size))
            }}
          >
            {FONT_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <ExprField
          label={el.polar ? tr('Marcas de ángulo (°)') : tr('Marcas en x')}
          value={el.xTicks}
          placeholder={tr('automáticas')}
          check={checkTicks}
          onChange={(s) => edit((d) => void (d.xTicks = s), 'xTicks')}
        />
        <ExprField
          label={el.polar ? tr('Marcas de radio') : tr('Marcas en y')}
          value={el.yTicks}
          placeholder={tr('automáticas')}
          check={checkTicks}
          onChange={(s) => edit((d) => void (d.yTicks = s), 'yTicks')}
        />
        {!el.polar && (
          <>
            {textField('xNames', tr('Nombres en x'), tr('Enero, Febrero…'))}
            {textField('yNames', tr('Nombres en y'), tr('Bajo, Alto…'))}
            {select(tr('Líneas de los ejes'), el.lines, LINES, (v) =>
              edit((d) => void (d.lines = v as AxisElement['lines']))
            )}
          </>
        )}
        {hasLegend(el) && (
          <label className="field">
            <span>{tr('Leyenda')}</span>
            <select
              value={el.legendPos}
              onChange={(e) => {
                const pos = e.target.value as LegendPos
                edit((d) => void (d.legendPos = pos))
              }}
            >
              {LEGENDS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label className="field-check">
        <input
          type="checkbox"
          checked={el.grid}
          onChange={(e) => {
            const grid = e.target.checked
            edit((d) => void (d.grid = grid))
          }}
        />
        <span>{tr('Rejilla')}</span>
      </label>
    </>
  )
}
