import type { Axis3DElement, Dash, Plot3, PlotMark } from '@/model/types'
import { makePlot3 } from '@/model/defaults'
import { LINE_WIDTHS } from '@/model/palette'
import { FUNC_SAMPLES } from '@/model/props'
import { compileExpr } from '@/math/expr'
import { curveOf, MAX_SURF, surfaceOf } from '@/math/sample3d'
import { checkConst, num } from './checks'
import ColorField from './ColorField'
import ExprField from './ExprField'
import NumField from './NumField'
import { MARKS } from './PlotPanel'
import PointTable from './PointTable'
import { DASHES } from './StylePanel'
import { tr } from '../../../shared/i18n'

interface Props {
  axis: Axis3DElement
  plot: Plot3
  /** Cambia el gráfico; con `tag`, los cambios seguidos se agrupan en un paso de deshacer. */
  edit: (recipe: (p: Plot3) => void, tag?: string) => void
}

/** Cómo se ve una superficie, en una sola lista. */
type Look = 'faceted' | 'flat' | 'interp' | 'solid' | 'mesh' | 'wire'

const LOOKS: { value: Look; label: string }[] = [
  { value: 'faceted', label: tr('Mapa de colores con bordes') },
  { value: 'flat', label: tr('Mapa de colores sin bordes') },
  { value: 'interp', label: tr('Mapa de colores degradado') },
  { value: 'solid', label: tr('Un solo color') },
  { value: 'mesh', label: tr('Malla con mapa de colores') },
  { value: 'wire', label: tr('Malla de un color') }
]

function lookOf(p: Plot3): Look {
  if (p.look === 'mesh') return p.style.stroke === null ? 'mesh' : 'wire'
  return p.style.fill === null ? p.shader : 'solid'
}

function setLook(p: Plot3, look: Look): void {
  p.look = look === 'mesh' || look === 'wire' ? 'mesh' : 'surf'
  p.shader = look === 'flat' || look === 'interp' ? look : 'faceted'
  p.style.fill = look === 'solid' ? '#ccccff' : null
  p.style.stroke = look === 'solid' || look === 'wire' ? '#0000ff' : null
}

/** Opciones de un gráfico de unos ejes 3D. */
export default function Plot3Panel({ axis, plot, edit }: Props) {
  const surf = plot.kind === 'surf'
  const look = lookOf(plot)
  const s = surf ? surfaceOf(plot, axis) : null
  const c = surf ? null : curveOf(plot, axis)
  const empty = surf ? !s?.z.some((r) => r.some((v) => v !== null)) : !c || c.pieces.length === 0
  const lost = plot.kind === 'data' && c ? plot.points.length - c.pieces.flat().length : 0

  const checkExpr = (text: string): string | null => {
    const r = surf ? compileExpr(text, 'x', 'y') : compileExpr(text, 't')
    return r.ok ? null : r.error
  }

  function setKind(kind: Plot3['kind']): void {
    if (kind === plot.kind) return
    const fresh = makePlot3(
      kind,
      axis.plots.findIndex((p) => p.id === plot.id)
    )
    edit((p) => {
      const points = p.points.length > 0 ? p.points : fresh.points
      Object.assign(p, fresh, { id: p.id, legend: p.legend, points })
    })
  }

  const expr = (k: 'exprX' | 'exprY' | 'exprZ', label: string, first: boolean) => (
    <ExprField
      id={first ? 'func-expr' : undefined}
      label={label}
      value={plot[k]}
      check={checkExpr}
      onChange={(t) => edit((p) => void (p[k] = t), k)}
      placeholder={surf ? 'x^2 - y^2, sin(x)*cos(y)…' : undefined}
      wide
    />
  )
  /** Extremo del dominio; `free` = lo que vale si se deja vacío ('' si es obligatorio). */
  const end = (k: 'min' | 'max' | 'yMin' | 'yMax', label: string, free: string) => {
    const lower = k === 'min' || k === 'yMin'
    const other = k === 'min' ? 'max' : k === 'max' ? 'min' : k === 'yMin' ? 'yMax' : 'yMin'
    const rest = k[0] === 'y' ? axis[other as 'yMin' | 'yMax'] : axis[lower ? 'xMax' : 'xMin']
    const o = num(plot[other], surf ? num(rest, NaN) : NaN)
    return (
      <ExprField
        label={label}
        value={plot[k]}
        placeholder={free || undefined}
        check={checkConst(
          (n) => !(lower ? n >= o : n <= o),
          lower ? tr('Debe ser menor que «hasta».') : tr('Debe ser mayor que «desde».'),
          surf
        )}
        onChange={(t) => edit((p) => void (p[k] = t), k)}
      />
    )
  }

  return (
    <div className="plot-editor">
      <label className="field field-wide">
        <span>{tr('Tipo')}</span>
        <select value={plot.kind} onChange={(e) => setKind(e.target.value as Plot3['kind'])}>
          <option value="surf">{tr('Superficie z = f(x, y)')}</option>
          <option value="curve">{tr('Curva: x(t), y(t), z(t)')}</option>
          <option value="data">{tr('Puntos (x, y, z)')}</option>
        </select>
      </label>
      {plot.kind === 'data' ? (
        <PointTable key={plot.id} plot={plot} edit={edit} />
      ) : (
        <div key={plot.kind}>
          {!surf && expr('exprX', 'x(t) =', true)}
          {!surf && expr('exprY', 'y(t) =', false)}
          {expr('exprZ', surf ? 'f(x, y) =' : 'z(t) =', surf)}
          <div className="field-grid">
            {surf ? (
              <>
                {end('min', tr('x desde'), axis.xMin)}
                {end('max', tr('x hasta'), axis.xMax)}
                {end('yMin', tr('y desde'), axis.yMin)}
                {end('yMax', tr('y hasta'), axis.yMax)}
              </>
            ) : (
              <>
                {end('min', tr('t desde'), '')}
                {end('max', tr('t hasta'), '')}
              </>
            )}
          </div>
        </div>
      )}
      {empty && <p className="field-error">{tr('No hay nada que dibujar dentro de estos ejes.')}</p>}
      {lost > 0 && (
        <p className="field-note">
          {tr('Puntos demasiado lejos de los ejes, que no se dibujan:')} {lost}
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
      {surf && (
        <label className="field field-wide">
          <span>{tr('Aspecto')}</span>
          <select
            value={look}
            onChange={(e) => {
              const v = e.target.value as Look
              edit((p) => setLook(p, v))
            }}
          >
            {LOOKS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {look === 'solid' && surf && (
        <ColorField
          label={tr('Color de las caras')}
          value={plot.style.fill}
          allowNone={false}
          onChange={(v, live) => edit((p) => void (p.style.fill = v), live ? 'fill' : undefined)}
        />
      )}
      {(!surf || look === 'solid' || look === 'wire') && (
        <ColorField
          label={look === 'solid' && surf ? tr('Color de los bordes') : 'Color'}
          value={plot.style.stroke}
          allowNone={look === 'solid' && surf}
          onChange={(v, live) => edit((p) => void (p.style.stroke = v), live ? 'stroke' : undefined)}
        />
      )}
      <div className="field-grid">
        {(!surf || (look !== 'flat' && look !== 'interp')) && (
          <label className="field">
            <span>{tr('Grosor')}</span>
            <select
              value={String(plot.style.lineWidth)}
              onChange={(e) => {
                const lw = Number(e.target.value)
                edit((p) => void (p.style.lineWidth = lw))
              }}
            >
              {!LINE_WIDTHS.some((w) => w.pt === plot.style.lineWidth) && (
                <option value={String(plot.style.lineWidth)}>{plot.style.lineWidth} pt</option>
              )}
              {LINE_WIDTHS.map((w) => (
                <option key={w.name} value={String(w.pt)}>
                  {w.name} ({w.pt} pt)
                </option>
              ))}
            </select>
          </label>
        )}
        {!surf && (
          <>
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
          </>
        )}
        {plot.kind !== 'data' && (
          <NumField
            label={surf ? tr('Puntos por lado (máx. {0})', MAX_SURF) : tr('Puntos')}
            value={plot.samples}
            onChange={(n) => {
              const samples = Math.round(Math.min(Math.max(n, FUNC_SAMPLES[0]), surf ? MAX_SURF : FUNC_SAMPLES[1]))
              edit((p) => void (p.samples = samples), 'samples')
            }}
          />
        )}
        {surf && (
          <NumField
            label={tr('Opacidad (0 a 1)')}
            value={plot.style.opacity}
            onChange={(n) => edit((p) => void (p.style.opacity = Math.min(Math.max(n, 0), 1)), 'opacity')}
          />
        )}
      </div>
      {!surf && plot.line && (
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
    </div>
  )
}
