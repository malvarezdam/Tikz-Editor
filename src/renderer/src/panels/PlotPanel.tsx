import type { AxisElement, Dash, Plot, PlotMark } from '@/model/types'
import { axisLimits, nearPoints, plotGeom } from '@/model/axis'
import { between, canBound, closesDown } from '@/model/plots'
import { funcVar } from '@/model/funcgeom'
import { makePlot } from '@/model/defaults'
import { LINE_WIDTHS, mixWhite } from '@/model/palette'
import { FUNC_SAMPLES } from '@/model/props'
import { compileExpr } from '@/math/expr'
import { checkConst, num } from './checks'
import ColorField from './ColorField'
import DataTable from './DataTable'
import ExprField from './ExprField'
import NumField from './NumField'
import { DASHES } from './StylePanel'
import { tr } from '../../../shared/i18n'

export const MARKS: { value: PlotMark; label: string }[] = [
  { value: 'none', label: tr('Ninguna') },
  { value: '*', label: tr('● Círculo relleno') },
  { value: 'o', label: tr('○ Círculo') },
  { value: 'square*', label: tr('■ Cuadrado relleno') },
  { value: 'square', label: tr('□ Cuadrado') },
  { value: 'triangle*', label: tr('▲ Triángulo relleno') },
  { value: 'triangle', label: tr('△ Triángulo') },
  { value: 'diamond*', label: tr('◆ Rombo relleno') },
  { value: 'diamond', label: '◇ Rombo' },
  { value: 'x', label: '× Aspa' },
  { value: '+', label: '+ Cruz' }
]

interface Props {
  axis: AxisElement
  plot: Plot
  /** Cambia el gráfico; con `tag`, los cambios seguidos se agrupan en un paso de deshacer. */
  edit: (recipe: (p: Plot) => void, tag?: string) => void
  editAxis: (recipe: (d: AxisElement) => void, tag?: string) => void
  /** Nombre con el que se elige un gráfico. */
  nameOf: (p: Plot) => string
}

/** Opciones de un gráfico de unos ejes. */
export default function PlotPanel({ axis, plot, edit, editAxis, nameOf }: Props) {
  const v = plot.kind === 'param' ? 't' : 'x'
  const g = plotGeom(plot, axis)
  const l = axisLimits(axis)
  const far = plot.kind === 'data' && l ? plot.points.length - nearPoints(plot, l, axis).length : 0
  const checkExpr = (text: string): string | null => {
    const r = compileExpr(text, v)
    return r.ok ? null : r.error
  }
  const isY = plot.kind === 'y'
  const { polar } = axis
  const isBetween = plot.kind === 'between'
  const between_ = isBetween ? between(plot, axis) : null
  const bounds = axis.plots.filter(canBound)
  /** Límites de los ejes como dominio por defecto. */
  const [lo, hi] = polar ? ['0', '2*pi'] : [axis.xMin, axis.xMax]
  /** Vacío = todo lo que dan los ejes. */
  const free = isY || isBetween

  function setKind(kind: Plot['kind']): void {
    if (kind === plot.kind) return
    const fresh = makePlot(kind, 0)
    edit((p) => {
      p.kind = kind
      p.exprX = fresh.exprX
      if (kind !== 'data') p.exprY = fresh.exprY
      p.min = fresh.min
      p.max = fresh.max
      p.smooth = fresh.smooth
      p.mark = fresh.mark
      p.line = true
      p.bar = false
      if (polar) p.exprX = 't'
      if (kind === 'data' && p.points.length === 0) p.points = fresh.points
    })
  }

  return (
    <div className="plot-editor">
      {!isBetween && (
        <label className="field field-wide">
          <span>{tr('Tipo')}</span>
          <select value={plot.kind} onChange={(e) => setKind(e.target.value as Plot['kind'])}>
            <option value="y">{polar ? tr('Función r = f(x), con x el ángulo') : tr('Función y = f(x)')}</option>
            <option value="param">{polar ? tr('Paramétrica: ángulo(t), r(t)') : tr('Paramétrica: x(t), y(t)')}</option>
            <option value="data">{tr('Tabla de datos')}</option>
          </select>
        </label>
      )}
      {plot.kind === 'data' ? (
        <DataTable key={plot.id} axis={axis} plot={plot} editAxis={editAxis} />
      ) : (
        // key: al cambiar de tipo cambia la variable y los campos empiezan de nuevo.
        <div key={plot.kind}>
          {isBetween && (
            <div className="field-grid">
              {(['a', 'b'] as const).map((k) => (
                <label key={k} className="field">
                  <span>{k === 'a' ? tr('Entre') : 'y'}</span>
                  <select
                    value={plot[k]}
                    onChange={(e) => {
                      const id = e.target.value
                      edit((p) => void (p[k] = id))
                    }}
                  >
                    {k === 'b' && <option value="">{tr('el eje horizontal')}</option>}
                    {bounds.map((q) => (
                      <option key={q.id} value={q.id}>
                        {nameOf(q)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          {plot.kind === 'param' && (
            <ExprField
              label={polar ? tr('ángulo(t) =') : 'x(t) ='}
              value={plot.exprX}
              check={checkExpr}
              onChange={(s) => edit((p) => void (p.exprX = s), 'exprX')}
              wide
            />
          )}
          {!isBetween && (
            <ExprField
              id="func-expr"
              label={isY ? (polar ? 'r(x) =' : 'f(x) =') : polar ? 'r(t) =' : 'y(t) ='}
              value={plot.exprY}
              check={checkExpr}
              onChange={(s) => edit((p) => void (p.exprY = s), 'exprY')}
              placeholder="sin(x), x^2, exp(-x), sqrt(x)…"
              wide
            />
          )}
          <div className="field-grid">
            <ExprField
              label={`${funcVar(free ? 'y' : 'param')} desde`}
              value={plot.min}
              placeholder={free ? lo : undefined}
              check={checkConst(
                (n) => n < num(plot.max, isY ? num(hi, Infinity) : Infinity),
                tr('Debe ser menor que «hasta».'),
                free
              )}
              onChange={(s) => edit((p) => void (p.min = s), 'min')}
            />
            <ExprField
              label={`${funcVar(free ? 'y' : 'param')} hasta`}
              value={plot.max}
              placeholder={free ? hi : undefined}
              check={checkConst(
                (n) => n > num(plot.min, isY ? num(lo, -Infinity) : -Infinity),
                tr('Debe ser mayor que «desde».'),
                free
              )}
              onChange={(s) => edit((p) => void (p.max = s), 'max')}
            />
          </div>
        </div>
      )}
      {typeof between_ === 'string' && <p className="field-error">{between_}</p>}
      {!isBetween && (!g || g.pieces.length === 0) && (
        <p className="field-error">{tr('No hay nada que dibujar dentro de estos ejes.')}</p>
      )}
      {far > 0 && (
        <p className="field-note">
          {tr('Puntos demasiado lejos de los ejes, que no se dibujan:')} {far}
        </p>
      )}
      <label className="field field-wide">
        <span>{tr('Nombre en la leyenda (fórmulas entre $...$)')}</span>
        <input
          type="text"
          value={plot.legend}
          placeholder={tr('sin leyenda')}
          onChange={(e) => {
            const legend = e.target.value
            edit((p) => void (p.legend = legend), 'legend')
          }}
        />
      </label>
      {plot.kind === 'data' && !polar && (
        <label className="field field-wide">
          <span>{tr('Dibujar como')}</span>
          <select
            value={plot.bar ? 'bar' : plot.line ? 'line' : 'marks'}
            onChange={(e) => {
              const how = e.target.value
              edit((p) => {
                p.bar = how === 'bar'
                p.line = how !== 'marks'
                p.mark = how === 'bar' ? 'none' : p.mark === 'none' ? '*' : p.mark
                if (how === 'bar') p.style.dash = 'solid'
                p.style.fill = how === 'bar' ? mixWhite(p.style.stroke ?? '#000000', 20) : null
              })
            }}
          >
            <option value="line">{tr('Línea')}</option>
            <option value="marks">{tr('Puntos sueltos (dispersión)')}</option>
            <option value="bar">{tr('Barras')}</option>
          </select>
        </label>
      )}
      {!isBetween && (
        <ColorField
          label={plot.bar ? tr('Borde') : 'Color'}
          value={plot.style.stroke}
          allowNone={false}
          onChange={(c, live) => edit((p) => void (p.style.stroke = c), live ? 'stroke' : undefined)}
        />
      )}
      {(isBetween || plot.bar || plot.line) && (
        <ColorField
          label={
            isBetween || plot.bar ? tr('Relleno') : closesDown(plot, axis) ? tr('Relleno hasta el eje') : tr('Relleno')
          }
          value={plot.style.fill}
          allowNone={!isBetween}
          onChange={(c, live) => edit((p) => void (p.style.fill = c), live ? 'fill' : undefined)}
        />
      )}
      {!isBetween && (
        <div className="field-grid">
          <label className="field">
            <span>{tr('Grosor')}</span>
            <select
              value={String(plot.style.lineWidth)}
              onChange={(e) => {
                const lw = Number(e.target.value)
                edit((p) => void (p.style.lineWidth = lw))
              }}
            >
              {LINE_WIDTHS.map((w) => (
                <option key={w.name} value={String(w.pt)}>
                  {w.name} ({w.pt} pt)
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{tr('Línea')}</span>
            <select
              value={plot.line ? plot.style.dash : ''}
              onChange={(e) => {
                const dash = e.target.value
                edit((p) => {
                  p.line = dash !== ''
                  if (dash !== '') p.style.dash = dash as Dash
                  else if (p.mark === 'none') p.mark = '*'
                })
              }}
            >
              <option value="">{tr('Sin línea')}</option>
              {DASHES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          {!plot.bar && (
            <label className="field">
              <span>{tr('Marcas')}</span>
              <select
                value={plot.mark}
                onChange={(e) => {
                  const mark = e.target.value as PlotMark
                  edit((p) => {
                    p.mark = mark
                    if (mark === 'none') p.line = true
                  })
                }}
              >
                {MARKS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {plot.kind !== 'data' && (
            <NumField
              label={tr('Puntos')}
              value={plot.samples}
              onChange={(n) => {
                const samples = Math.round(Math.min(Math.max(n, FUNC_SAMPLES[0]), FUNC_SAMPLES[1]))
                edit((p) => void (p.samples = samples), 'samples')
              }}
            />
          )}
        </div>
      )}
      {!isBetween && !plot.bar && (
        <label className="field-check">
          <input
            type="checkbox"
            checked={plot.smooth}
            onChange={(e) => {
              const smooth = e.target.checked
              edit((p) => void (p.smooth = smooth))
            }}
          />
          <span>{tr('Curva suavizada')}</span>
        </label>
      )}
      {isBetween && (
        <NumField
          label={tr('Opacidad (0 a 1)')}
          value={plot.style.opacity}
          onChange={(n) => edit((p) => void (p.style.opacity = Math.min(Math.max(n, 0), 1)), 'opacity')}
        />
      )}
    </div>
  )
}
