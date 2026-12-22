import { describe, expect, it } from 'vitest'
import { arcFromDrag, createFromDrag, isCreateTool } from './create'

describe('crear rejillas y arcos', () => {
  it('rejilla: clic 4×3; arrastre = caja', () => {
    expect(isCreateTool('grid')).toBe(true)
    expect(isCreateTool('arc')).toBe(false)
    expect(createFromDrag('grid', { x: 1, y: 1 }, { x: 1, y: 1 })).toMatchObject({
      type: 'grid',
      center: { x: 1, y: 1 },
      w: 4,
      h: 3
    })
    expect(createFromDrag('grid', { x: 0, y: 0 }, { x: 2, y: -1 })).toMatchObject({
      type: 'grid',
      center: { x: 1, y: -0.5 },
      w: 2,
      h: 1
    })
  })

  it('arco: clic de 0° a 90°; arrastre desde el centro, con y sin imán', () => {
    expect(arcFromDrag({ x: 1, y: 1 }, { x: 1, y: 1 }, 0.25, true)).toMatchObject({ r: 1, start: 0, end: 90 })
    expect(arcFromDrag({ x: 0, y: 0 }, { x: 1.1, y: 1.3 }, 0.25, true)).toMatchObject({ r: 1.75, start: 45, end: 135 })
    expect(arcFromDrag({ x: 0, y: 0 }, { x: 0, y: -2 }, 0.25, false)).toMatchObject({ r: 2, start: -90, end: 0 })
    expect(arcFromDrag({ x: 0, y: 0 }, { x: 0.12, y: 0 }, 0.25, true)).toMatchObject({ r: 0.25, start: 0 })
    expect(Object.is(arcFromDrag({ x: 0, y: 0 }, { x: 2, y: -0.001 }, 0.25, false).start, 0)).toBe(true)
  })
})
