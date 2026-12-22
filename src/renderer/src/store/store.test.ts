import { beforeEach, describe, expect, it } from 'vitest'
import { emptyDoc, makeRect, makeText } from '@/model/defaults'
import { ptToPx, snappedDelta, snapPoint, snapValue, toModel, toScreen } from '@/canvas/viewport'
import { cloneElements, getElement, reorderList, useDoc } from './doc'
import { INITIAL_VIEWPORT, useUi } from './ui'

beforeEach(() => {
  useDoc.setState({ doc: emptyDoc() })
  useUi.setState({ tool: 'select', selection: [], viewport: { ...INITIAL_VIEWPORT } })
})

describe('doc', () => {
  it('addElement añade al final', () => {
    const a = makeRect({ x: 0, y: 0 }, 1, 1)
    const b = makeRect({ x: 2, y: 2 }, 3, 4)
    useDoc.getState().addElement(a)
    useDoc.getState().addElement(b)
    const { elements } = useDoc.getState().doc
    expect(elements).toHaveLength(2)
    expect(elements[1].id).toBe(b.id)
  })

  it('updateElement modifica con recipe', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    useDoc.getState().addElement(r)
    useDoc.getState().updateElement(r.id, (el) => {
      if (el.type === 'rect') el.w = 5
    })
    const updated = getElement(r.id)
    expect(updated?.type).toBe('rect')
    if (updated?.type === 'rect') {
      expect(updated.w).toBe(5)
    }
  })

  it('updateElement con id inexistente no cambia nada', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    useDoc.getState().addElement(r)
    const before = useDoc.getState().doc
    useDoc.getState().updateElement('nope', (el) => {
      if (el.type === 'rect') el.w = 99
    })
    expect(useDoc.getState().doc).toEqual(before)
  })

  it('removeElements borra por id', () => {
    const a = makeRect({ x: 0, y: 0 }, 1, 1)
    const b = makeRect({ x: 1, y: 1 }, 1, 1)
    const c = makeRect({ x: 2, y: 2 }, 1, 1)
    useDoc.getState().addElement(a)
    useDoc.getState().addElement(b)
    useDoc.getState().addElement(c)
    useDoc.getState().removeElements([a.id, c.id])
    const { elements } = useDoc.getState().doc
    expect(elements).toHaveLength(1)
    expect(elements[0].id).toBe(b.id)
  })

  it('es inmutable', () => {
    const d1 = useDoc.getState().doc
    useDoc.getState().addElement(makeRect({ x: 0, y: 0 }, 1, 1))
    expect(useDoc.getState().doc).not.toBe(d1)
    expect(d1.elements).toHaveLength(0)
  })

  it('setDoc reemplaza el documento', () => {
    const next = emptyDoc()
    next.elements.push(makeRect({ x: 1, y: 2 }, 3, 4))
    useDoc.getState().setDoc(next)
    expect(useDoc.getState().doc).toEqual(next)
    expect(useDoc.getState().doc.elements).toHaveLength(1)
  })

  it('moveElements mueve rect y texto', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    const t = makeText({ x: 1, y: 1 }, 'hola')
    useDoc.getState().addElement(r)
    useDoc.getState().addElement(t)
    useDoc.getState().moveElements([r.id, t.id], 0.5, -0.25)
    const rAfter = getElement(r.id)
    const tAfter = getElement(t.id)
    expect(rAfter?.type).toBe('rect')
    if (rAfter?.type === 'rect') expect(rAfter.center).toEqual({ x: 0.5, y: -0.25 })
    expect(tAfter?.type).toBe('text')
    if (tAfter?.type === 'text') expect(tAfter.pos).toEqual({ x: 1.5, y: 0.75 })
  })

  it('moveElements ignora bloqueados y no seleccionados', () => {
    const a = makeRect({ x: 0, y: 0 }, 1, 1)
    a.locked = true
    const b = makeRect({ x: 0, y: 0 }, 1, 1)
    const c = makeRect({ x: 0, y: 0 }, 1, 1)
    useDoc.getState().addElement(a)
    useDoc.getState().addElement(b)
    useDoc.getState().addElement(c)
    useDoc.getState().moveElements([a.id, b.id], 1, 0)
    const aAfter = getElement(a.id)
    const bAfter = getElement(b.id)
    const cAfter = getElement(c.id)
    if (aAfter?.type === 'rect') expect(aAfter.center.x).toBe(0)
    if (bAfter?.type === 'rect') expect(bAfter.center.x).toBe(1)
    if (cAfter?.type === 'rect') expect(cAfter.center.x).toBe(0)
  })

  it('moveElements con desplazamiento 0 no cambia el documento', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    useDoc.getState().addElement(r)
    const d1 = useDoc.getState().doc
    useDoc.getState().moveElements([r.id], 0, 0)
    expect(useDoc.getState().doc).toBe(d1)
  })
})

describe('ui', () => {
  it('setTool y select', () => {
    useUi.getState().setTool('rect')
    expect(useUi.getState().tool).toBe('rect')
    const ids = ['a']
    useUi.getState().select(ids)
    ids.push('b')
    expect(useUi.getState().selection).toEqual(['a'])
  })

  it('clearSelection', () => {
    useUi.getState().select(['a', 'b'])
    useUi.getState().clearSelection()
    expect(useUi.getState().selection).toEqual([])
  })

  it('zoomAt mantiene fijo el punto bajo el cursor', () => {
    useUi.getState().setViewport({ panX: 100, panY: 200, zoom: 1 })
    const m1 = toModel({ x: 300, y: 50 }, useUi.getState().viewport)
    useUi.getState().zoomAt(300, 50, 2)
    const nextViewport = useUi.getState().viewport
    const m2 = toModel({ x: 300, y: 50 }, nextViewport)
    expect(m2.x).toBeCloseTo(m1.x)
    expect(m2.y).toBeCloseTo(m1.y)
    expect(nextViewport.zoom).toBe(2)
  })

  it('zoomAt limita el zoom', () => {
    useUi.getState().zoomAt(0, 0, 1000)
    expect(useUi.getState().viewport.zoom).toBe(8)
    useUi.getState().zoomAt(0, 0, 0.00001)
    expect(useUi.getState().viewport.zoom).toBe(0.1)
  })

  it('panBy desplaza', () => {
    useUi.getState().panBy(10, -5)
    expect(useUi.getState().viewport.panX).toBe(10)
    expect(useUi.getState().viewport.panY).toBe(-5)
  })
})

describe('viewport', () => {
  it('toScreen y toModel son inversas', () => {
    const v = { panX: 50, panY: 300, zoom: 1.5 }
    const p = { x: 1.25, y: -2 }
    const back = toModel(toScreen(p, v), v)
    expect(back.x).toBeCloseTo(p.x)
    expect(back.y).toBeCloseTo(p.y)
    expect(toScreen({ x: 1, y: 1 }, { panX: 0, panY: 0, zoom: 1 })).toEqual({ x: 40, y: -40 })
  })

  it('snapValue', () => {
    expect(snapValue(0.13, 0.25)).toBe(0.25)
    expect(snapValue(0.1, 0.25)).toBe(0)
    expect(snapValue(-0.1, 0.25)).toBe(0)
    expect(snapValue(0.3, 0.1)).toBe(0.3)
  })

  it('snapPoint desactivado y ptToPx', () => {
    expect(snapPoint({ x: 0.13, y: 0.13 }, 0.25, false)).toEqual({ x: 0.13, y: 0.13 })
    expect(ptToPx(28.4528, 1)).toBeCloseTo(40)
  })

  it('snappedDelta', () => {
    expect(snappedDelta({ x: 0.1, y: 0 }, { x: 0.4, y: 0.12 }, 0.25, true)).toEqual({ x: 0.25, y: 0 })
    const raw = snappedDelta({ x: 0.1, y: 0 }, { x: 0.4, y: 0.12 }, 0.25, false)
    expect(raw.x).toBeCloseTo(0.3)
    expect(raw.y).toBeCloseTo(0.12)
  })
})

describe('edición', () => {
  it('duplicateElements copia con id nuevo y desplazada', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    useDoc.getState().addElement(r)
    const ids = useDoc.getState().duplicateElements([r.id], 0.5, -0.5)
    expect(ids).toHaveLength(1)
    expect(ids[0]).not.toBe(r.id)
    const { elements } = useDoc.getState().doc
    expect(elements).toHaveLength(2)
    const orig = elements[0]
    const copy = elements[1]
    if (orig.type === 'rect') expect(orig.center).toEqual({ x: 0, y: 0 })
    if (copy.type === 'rect') expect(copy.center).toEqual({ x: 0.5, y: -0.5 })
  })

  it('cloneElements quita name y no toca el original', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    r.name = 'n1'
    const [c] = cloneElements([r], 1, 0)
    expect(c.name).toBeUndefined()
    expect(c.id).not.toBe(r.id)
    expect(r.center.x).toBe(0)
    if (c.type === 'rect') expect(c.center.x).toBe(1)
  })

  it('insertElements añade al final', () => {
    const a = makeRect({ x: 0, y: 0 }, 1, 1)
    const b = makeRect({ x: 1, y: 1 }, 1, 1)
    const c = makeRect({ x: 2, y: 2 }, 1, 1)
    useDoc.getState().addElement(a)
    useDoc.getState().insertElements([b, c])
    expect(useDoc.getState().doc.elements.map((e) => e.id)).toEqual([a.id, b.id, c.id])
  })

  it('reorderList front y back', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
    expect(reorderList(list, new Set(['a', 'c']), 'front').map((x) => x.id)).toEqual(['b', 'd', 'a', 'c'])
    expect(reorderList(list, new Set(['b', 'd']), 'back').map((x) => x.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('reorderList forward y backward', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
    expect(reorderList(list, new Set(['a']), 'forward').map((x) => x.id)).toEqual(['b', 'a', 'c', 'd'])
    expect(reorderList(list, new Set(['d']), 'forward').map((x) => x.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(reorderList(list, new Set(['c']), 'backward').map((x) => x.id)).toEqual(['a', 'c', 'b', 'd'])
    expect(reorderList(list, new Set(['a', 'b']), 'forward').map((x) => x.id)).toEqual(['c', 'a', 'b', 'd'])
  })

  it('reorder en el store', () => {
    const a = makeRect({ x: 0, y: 0 }, 1, 1)
    const b = makeRect({ x: 1, y: 1 }, 1, 1)
    const c = makeRect({ x: 2, y: 2 }, 1, 1)
    useDoc.getState().addElement(a)
    useDoc.getState().addElement(b)
    useDoc.getState().addElement(c)
    useDoc.getState().reorder([a.id], 'front')
    const { elements } = useDoc.getState().doc
    expect(elements[elements.length - 1].id).toBe(a.id)
  })
})
