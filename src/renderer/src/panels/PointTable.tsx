import { useLayoutEffect, useRef, useState } from 'react'
import type { Plot3, Point3 } from '@/model/types'
import { cellNumber } from '@/model/plots'
import { Cell, MAX_ROWS } from './DataTable'
import { tr } from '../../../shared/i18n'

const KEYS = ['x', 'y', 'z'] as const
type Key = (typeof KEYS)[number]

/**
 * Escribe una tabla en `points` a partir de la fila `row` y la columna `key` (MUTA). En la primera celda, y con las tres
 * columnas, sustituye a todos los datos. Devuelve las filas descartadas por no tener números.
 */
export function pastePoints(points: Point3[], row: number, key: Key, table: string[][]): number {
  const from = KEYS.indexOf(key)
  const good: (number | null)[][] = []
  let lost = 0
  table.forEach((cells, i) => {
    const nums = cells.slice(0, 3 - from).map(cellNumber)
    if (nums.some((n) => n === null)) {
      // La primera fila sin ningún número es la cabecera.
      if (i > 0 || nums.some((n) => n !== null)) lost++
    } else good.push(nums)
  })
  if (good.length === 0) return lost
  if (row === 0 && good.every((r) => r.length === 3)) points.length = 0
  good.forEach((nums, i) => {
    const q = points[row + i] ?? { x: 0, y: 0, z: 0 }
    nums.forEach((n, k) => (q[KEYS[from + k]] = n!))
    points[row + i] = q
  })
  return lost
}

interface Props {
  plot: Plot3
  edit: (recipe: (p: Plot3) => void, tag?: string) => void
}

/** Puntos de un gráfico 3D en una tabla editable; se puede pegar una de tres columnas. */
export default function PointTable({ plot, edit }: Props) {
  const [skipped, setSkipped] = useState(0)
  const body = useRef<HTMLTableSectionElement>(null)
  /** Celda [fila, columna] que recibe el cursor cuando exista. */
  const follow = useRef<[number, number] | null>(null)
  const { points } = plot

  function paste(row: number, key: Key, table: string[][]): void {
    let lost = 0
    edit((p) => void (lost = pastePoints(p.points, row, key, table)))
    setSkipped(lost)
  }

  // Al escribir en la fila vacía se crea el punto (con ceros en lo demás) y se sigue en su celda.
  useLayoutEffect(() => {
    if (!follow.current) return
    const [row, col] = follow.current
    follow.current = null
    const input = body.current?.rows[row]?.cells[col]?.querySelector('input')
    input?.focus()
    input?.setSelectionRange(input.value.length, input.value.length)
  }, [points.length])

  return (
    <div className="field field-wide">
      <span>{tr('Puntos (se pueden pegar de Excel o de un CSV, con tres columnas)')}</span>
      <div className="data-table">
        <table>
          <thead>
            <tr>
              {KEYS.map((k) => (
                <th key={k}>{k}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody ref={body}>
            {points.slice(0, MAX_ROWS).map((q, i) => (
              <tr key={i}>
                {KEYS.map((k) => (
                  <td key={k}>
                    <Cell
                      value={String(q[k])}
                      label={tr('{0}, fila {1}', k, i + 1)}
                      onText={(t) => {
                        const v = cellNumber(t)
                        if (v === null) return false
                        setSkipped(0)
                        edit((p) => void (p.points[i][k] = v), `${i}${k}`)
                        return true
                      }}
                      onTable={(t) => paste(i, k, t)}
                    />
                  </td>
                ))}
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
                {KEYS.map((k, c) => (
                  <td key={`${points.length}${k}`}>
                    <Cell
                      value=""
                      label={tr('{0}, fila nueva', k)}
                      placeholder="+"
                      onText={(t) => {
                        if (t.trim() === '') return true
                        const v = cellNumber(t)
                        if (v === null) return false
                        follow.current = [points.length, c]
                        edit((p) => void p.points.push({ x: 0, y: 0, z: 0, [k]: v }))
                        return true
                      }}
                      onTable={(t) => paste(points.length, k, t)}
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
