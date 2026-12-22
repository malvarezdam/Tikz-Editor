import type { FuncElement } from '@/model/types'
import { funcGeom, funcVar, LIMIT_CM } from '@/model/funcgeom'
import { compileExpr, renameVar } from '@/math/expr'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { checkConst, num } from './checks'
import ExprField from './ExprField'
import { tr } from '../../../shared/i18n'

type TextKey = 'exprX' | 'exprY' | 'min' | 'max' | 'yMin' | 'yMax'

/** Expresión, dominio y opciones de una función. */
export default function FuncPanel({ el }: { el: FuncElement }) {
  const v = funcVar(el.mode)
  const g = funcGeom(el)

  function edit(recipe: (d: FuncElement) => void, tag?: string): void {
    record(
      () =>
        useDoc.getState().updateElement(el.id, (d) => {
          if (d.type === 'func') recipe(d)
        }),
      tag
    )
  }
  const set = (k: TextKey) => (text: string) => edit((d) => void (d[k] = text), `func:${el.id}:${k}`)
  const checkExpr = (text: string): string | null => {
    const r = compileExpr(text, v)
    return r.ok ? null : r.error
  }

  function setMode(mode: FuncElement['mode']): void {
    if (mode === el.mode) return
    edit((d) => {
      // y = f(x) equivale a x = t, y = f(t): al cambiar de tipo la curva no cambia.
      d.exprY = renameVar(d.exprY, funcVar(d.mode), funcVar(mode))
      d.exprX = 't'
      d.mode = mode
    })
  }

  return (
    <>
      <label className="field field-wide">
        <span>{tr('Tipo de función')}</span>
        <select value={el.mode} onChange={(e) => setMode(e.target.value as FuncElement['mode'])}>
          <option value="y">y = f(x)</option>
          <option value="param">{tr('Paramétrica: x(t), y(t)')}</option>
        </select>
      </label>
      {/* key: al cambiar de tipo cambia la variable y los campos empiezan de nuevo. */}
      <div key={el.mode}>
        {el.mode === 'param' && (
          <ExprField label="x(t) =" value={el.exprX} check={checkExpr} onChange={set('exprX')} wide />
        )}
        <ExprField
          id="func-expr"
          label={el.mode === 'param' ? 'y(t) =' : 'f(x) ='}
          value={el.exprY}
          check={checkExpr}
          onChange={set('exprY')}
          placeholder="sin(x), x^2, exp(-x), sqrt(x)…"
          wide
        />
        <div className="field-grid">
          <ExprField
            label={`${v} desde`}
            value={el.min}
            check={checkConst((n) => n < num(el.max, Infinity), tr('Debe ser menor que «hasta».'))}
            onChange={set('min')}
          />
          <ExprField
            label={`${v} hasta`}
            value={el.max}
            check={checkConst((n) => n > num(el.min, -Infinity), tr('Debe ser mayor que «desde».'))}
            onChange={set('max')}
          />
          <ExprField
            label={tr('Cortar bajo y =')}
            value={el.yMin}
            placeholder={tr('sin corte')}
            check={checkConst((n) => n < num(el.yMax, Infinity), tr('Debe ser menor que el otro corte.'), true)}
            onChange={set('yMin')}
          />
          <ExprField
            label={tr('Cortar sobre y =')}
            value={el.yMax}
            placeholder={tr('sin corte')}
            check={checkConst((n) => n > num(el.yMin, -Infinity), tr('Debe ser mayor que el otro corte.'), true)}
            onChange={set('yMax')}
          />
        </div>
      </div>
      {(!g || g.pieces.length === 0) && <p className="field-error">{tr('No hay nada que dibujar en ese dominio.')}</p>}
      {g?.cut && g.pieces.length > 0 && (
        <p className="field-note">
          {tr('Cortada a')} {LIMIT_CM} {tr('cm de su origen. Usa los cortes en y, o baja la escala para ver más.')}
        </p>
      )}
      <label className="field-check">
        <input
          type="checkbox"
          checked={el.smooth}
          onChange={(e) => {
            const smooth = e.target.checked
            edit((d) => void (d.smooth = smooth))
          }}
        />
        <span>{tr('Curva suavizada')}</span>
      </label>
    </>
  )
}
