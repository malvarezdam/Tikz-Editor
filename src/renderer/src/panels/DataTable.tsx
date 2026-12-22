import { useLayoutEffect, useRef, useState } from 'react'
import type { AxisElement, Plot, Point } from '@/model/types'
import { joinNames, splitNames } from '@/model/axis'
import { applyTable, cellNumber, pasteAt, showAll } from '@/model/plots'
import { parseTable } from '@/io/csv'
import { tr } from '../../../shared/i18n'

/** Filas que se enseñan: con más, la tabla iría lenta y nadie las edita a mano. */
export const MAX_ROWS = 300

interface CellProps {
  value: string
  label: string
  placeholder?: string
  /** Guarda el texto si vale. Devuelve false si no vale. */
  onText: (text: string) => boolean
  onTable: (table: string[][]) => void
}

/** Celda: guarda en cada pulsación que deja un valor correcto; al salir enseña lo guardado. */
export function Cell({ value, label, placeholder, onText, onTable }: CellProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [bad, setBad] = useState(false)
  return (
    <input
      type="text"
      className={bad ? 'invalid' : undefined}
      aria-label={label}
      value={draft ?? value}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => {
        setDraft(e.target.value)
        setBad(!onText(e.target.value))
      }}
      onBlur={() => {
        setDraft(null)
        setBad(false)
      }}
      onPaste={(e) => {
        const text = e.clipboardData.getData('text/plain')
        // Un valor suelto se pega como en cualquier campo.
        if (!/[\t\n;(]/.test(text.trim())) return
        e.preventDefault()
        e.currentTarget.blur()
        onTable(parseTable(text))
      }}
      onKeyDown={(e) => {
        const step = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
        if (e.key === 'Escape') e.currentTarget.blur()
        if (step === 0) return
        // La misma columna de la fila de al lado.
        const td = e.currentTarget.closest('td')!
        const row = td.parentElement as HTMLTableRowElement
        const next = row.parentElement!.children[row.sectionRowIndex + step] as HTMLTableRowElement | undefined
        const input = next?.cells[td.cellIndex]?.querySelector('input')
        e.preventDefault()
        input?.focus()
        input?.select()
      }}
    />
  )
}

interface Props {
  axis: AxisElement
  plot: Plot
  editAxis: (recipe: (d: AxisElement) => void, tag?: string) => void
}

/** Datos de un gráfico en una tabla editable. Una tabla de Excel o CSV se pega en cualquier celda. */
export default function DataTable({ axis, plot, editAxis }: Props) {
  const [skipped, setSkipped] = useState(0)
  /** Fila recién creada que debe recibir el cursor. */
  const follow = useRef<number | null>(null)
  const body = useRef<HTMLTableSectionElement>(null)
  /** Posición escrita en la fila nueva, a la espera de su valor. */
  const [newPos, setNewPos] = useState<number | null>(null)
  const { points } = plot
  const flat = plot.bar && axis.barDir === 'x'
  /** En barras horizontales la posición es la y. */
  const [pos, val]: ['x' | 'y', 'x' | 'y'] = flat ? ['y', 'x'] : ['x', 'y']
  const namesKey = flat ? 'yNames' : 'xNames'
  const named = !axis.polar && axis[namesKey] !== '' && (flat ? axis.yTicks : axis.xTicks) === ''
  const names = named ? splitNames(axis[namesKey]) : []
  const shown = points.slice(0, MAX_ROWS)
  const nextPos = points.length === 0 ? 1 : points[points.length - 1][pos] + 1

  function edit(recipe: (p: Plot, d: AxisElement) => void, tag?: string): void {
    setSkipped(0)
    editAxis(
      (d) => {
        const p = d.plots.find((q) => q.id === plot.id)
        if (p) recipe(p, d)
      },
      tag && `${plot.id}:${tag}`
    )
  }

  function paste(row: number, key: 'x' | 'y', table: string[][]): void {
    let lost = 0
    edit((p, d) => {
      // En la primera celda, la tabla sustituye a los datos; en otra, se escribe a partir de ella.
      if (row === 0 && key === pos) {
        lost = applyTable(d, plot.id, table)
        showAll(d)
      } else lost = pasteAt(p, row, key, table)
    })
    setSkipped(lost)
  }

  const number = (i: number, key: 'x' | 'y', label: string) => (
    <td>
      <Cell
        value={String(points[i][key])}
        label={tr('{0}, fila {1}', label, i + 1)}
        onText={(t) => {
          const v = cellNumber(t)
          if (v === null) return false
          edit((p) => void (p.points[i][key] = v), `${i}${key}`)
          return true
        }}
        onTable={(t) => paste(i, key, t)}
      />
    </td>
  )
  const heads = axis.polar ? [tr('Ángulo (°)'), tr('Radio')] : flat ? [tr('Posición'), tr('Valor')] : ['x', 'y']

  function addRow(q: Point): void {
    edit((p) => void p.points.push(q))
    follow.current = points.length
  }

  // Tras crear una fila se sigue escribiendo en ella, detrás de lo ya escrito. Antes de la próxima tecla: por eso no
  // puede esperar al siguiente fotograma.
  useLayoutEffect(() => {
    if (follow.current === null) return
    const cells = body.current?.rows[follow.current]?.querySelectorAll('input')
    const input = cells?.[cells.length - 1]
    follow.current = null
    input?.focus()
    input?.setSelectionRange(input.value.length, input.value.length)
  }, [points.length])

  return (
    <div className="field field-wide">
      <span>{tr('Datos (se pueden pegar de Excel o de un CSV, con varias columnas)')}</span>
      <div className="data-table">
        <table>
          <thead>
            <tr>
              {named && <th>{tr('Nombre')}</th>}
              <th>{heads[0]}</th>
              <th>{heads[1]}</th>
              <th />
            </tr>
          </thead>
          <tbody ref={body}>
            {shown.map((q, i) => (
              <tr key={i}>
                {named && (
                  <td>
                    <Cell
                      value={names[q[pos] - 1] ?? ''}
                      label={tr('Nombre, fila {0}', i + 1)}
                      onText={(t) => {
                        const k = q[pos] - 1
                        if (!Number.isInteger(k) || k < 0 || k > 500) return false
                        edit((_, d) => {
                          const list = splitNames(d[namesKey])
                          while (list.length <= k) list.push('')
                          list[k] = t
                          d[namesKey] = joinNames(list)
                        }, `name${k}`)
                        return true
                      }}
                      onTable={(t) => paste(i, pos, t)}
                    />
                  </td>
                )}
                {number(i, pos, heads[0])}
                {number(i, val, heads[1])}
                <td>
                  <button
                    type="button"
                    className="plot-del"
                    title={tr('Quitar esta fila')}
                    onClick={() => edit((p) => void p.points.splice(i, 1))}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
            {points.length <= MAX_ROWS && (
              <tr key="new">
                {named && <td />}
                {[pos, val].map((key, c) => (
                  <td key={`${points.length}${key}`}>
                    <Cell
                      value={c === 0 && newPos !== null ? String(newPos) : ''}
                      label={tr('{0}, fila nueva', heads[c])}
                      placeholder={c === 0 ? String(nextPos) : '+'}
                      onText={(t) => {
                        if (t.trim() === '') {
                          if (c === 0) setNewPos(null)
                          return true
                        }
                        const v = cellNumber(t)
                        if (v === null) return false
                        // La posición sola no crea nada hasta que hay un valor.
                        if (c === 0) {
                          setNewPos(v)
                          return true
                        }
                        const at = newPos ?? nextPos
                        setNewPos(null)
                        addRow(flat ? { x: v, y: at } : { x: at, y: v })
                        return true
                      }}
                      onTable={(t) => paste(points.length, key, t)}
                    />
                  </td>
                ))}
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {points.length > MAX_ROWS && (
        <span className="field-note">
          {tr('Se ven las primeras')} {MAX_ROWS} {tr('filas de')} {points.length}.
        </span>
      )}
      {skipped > 0 && (
        <span className="field-error">
          {tr('Filas ignoradas por no tener números:')} {skipped}
        </span>
      )}
    </div>
  )
}
