import { describe, expect, it } from 'vitest'
import { makeConnector, makeRect } from './defaults'
import { expandGroups, groupMembers, selectionUnits } from './groups'

const a = { ...makeRect({ x: 0, y: 0 }, 1, 1), group: 'g1' }
const b = makeRect({ x: 2, y: 0 }, 1, 1)
const c = { ...makeRect({ x: 4, y: 0 }, 1, 1), group: 'g1' }
const d = { ...makeRect({ x: 6, y: 0 }, 1, 1), locked: true }
const k = makeConnector(a.id, b.id)
const els = [a, b, c, d, k]

describe('grupos', () => {
  it('groupMembers y expandGroups', () => {
    expect(groupMembers(els, c.id)).toEqual([a.id, c.id])
    expect(groupMembers(els, b.id)).toEqual([b.id])
    expect(groupMembers(els, 'nada')).toEqual(['nada'])
    expect(expandGroups(els, [b.id, c.id])).toEqual([a.id, b.id, c.id])
    expect(expandGroups(els, ['nada', d.id])).toEqual([d.id])
  })

  it('selectionUnits agrupa por grupo y descarta conectores y bloqueados', () => {
    const units = selectionUnits(els, [c.id, b.id, a.id, d.id, k.id])
    expect(units.map((u) => u.map((e) => e.id))).toEqual([[a.id, c.id], [b.id]])
  })
})
