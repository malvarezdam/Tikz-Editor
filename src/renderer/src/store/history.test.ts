import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDoc, makeRect } from '@/model/defaults'
import { useDoc } from './doc'
import { useUi } from './ui'
import { HISTORY_LIMIT, MERGE_MS, record, useHistory } from './history'

const els = () => useDoc.getState().doc.elements
/** Centro x del primer elemento (rect), o NaN. */
const cx = (): number => {
  const e = els()[0]
  return e && e.type === 'rect' ? e.center.x : NaN
}

beforeEach(() => {
  useDoc.setState({ doc: emptyDoc() })
  useUi.setState({ selection: [] })
  useHistory.getState().clear()
})

describe('history', () => {
  it('commit sin cambios no añade paso', () => {
    useHistory.getState().commit(els())
    expect(useHistory.getState().past).toHaveLength(0)
  })

  it('deshacer y rehacer', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    record(() => useDoc.getState().addElement(r))
    record(() => useDoc.getState().moveElements([r.id], 1, 0))
    useHistory.getState().undo()
    expect(cx()).toBe(0)
    useHistory.getState().undo()
    expect(els()).toHaveLength(0)
    useHistory.getState().undo()
    expect(els()).toHaveLength(0)
    useHistory.getState().redo()
    useHistory.getState().redo()
    expect(cx()).toBe(1)
  })

  it('un cambio nuevo borra lo rehacible', () => {
    record(() => useDoc.getState().addElement(makeRect({ x: 0, y: 0 }, 1, 1)))
    useHistory.getState().undo()
    expect(useHistory.getState().future).toHaveLength(1)
    record(() => useDoc.getState().addElement(makeRect({ x: 2, y: 0 }, 1, 1)))
    expect(useHistory.getState().future).toHaveLength(0)
  })

  it('misma etiqueta en menos de MERGE_MS forma un solo paso', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    record(() => useDoc.getState().addElement(r))
    let before = els()
    useDoc.getState().moveElements([r.id], 1, 0)
    useHistory.getState().commit(before, 'nudge', 1000)
    before = els()
    useDoc.getState().moveElements([r.id], 1, 0)
    useHistory.getState().commit(before, 'nudge', 1500)
    expect(useHistory.getState().past).toHaveLength(2)
    before = els()
    useDoc.getState().moveElements([r.id], 1, 0)
    useHistory.getState().commit(before, 'nudge', 1500 + MERGE_MS)
    expect(useHistory.getState().past).toHaveLength(3)
    useHistory.getState().undo()
    useHistory.getState().undo()
    expect(cx()).toBe(0)
  })

  it('deshacer quita de la selección lo que ya no existe', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    record(() => useDoc.getState().addElement(r))
    useUi.getState().select([r.id])
    useHistory.getState().undo()
    expect(useUi.getState().selection).toEqual([])
  })

  it('guarda como máximo HISTORY_LIMIT pasos', () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      record(() => useDoc.getState().addElement(makeRect({ x: i, y: 0 }, 1, 1)))
    }
    expect(useHistory.getState().past).toHaveLength(HISTORY_LIMIT)
  })
})
