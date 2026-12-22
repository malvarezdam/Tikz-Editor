import { describe, expect, it } from 'vitest'
import { makeEllipse, makeRect, makeText } from './defaults'
import { boxFromPoints, elementBox, elementsInBox, hitTest, hitTopmost, round6, translate, unionBox } from './geom'

describe('geom', () => {
  it('elementBox de rect', () => {
    const r = makeRect({ x: 1, y: 1 }, 2, 4)
    expect(elementBox(r)).toEqual({ minX: 0, minY: -1, maxX: 2, maxY: 3 })
  })

  it('elementBox de ellipse', () => {
    const e = makeEllipse({ x: 0, y: 0 }, 2, 1)
    expect(elementBox(e)).toEqual({ minX: -2, minY: -1, maxX: 2, maxY: 1 })
  })

  it('elementBox de text según anchor', () => {
    const t = makeText({ x: 0, y: 0 }, 'abcd')
    const em = 10 / 28.4528
    const centerBox = elementBox(t)
    expect(centerBox.maxX).toBeCloseTo(em)
    expect(centerBox.minX).toBeCloseTo(-em)

    t.anchor = 'west'
    expect(elementBox(t).minX).toBeCloseTo(0)

    t.anchor = 'north east'
    const neBox = elementBox(t)
    expect(neBox.maxX).toBeCloseTo(0)
    expect(neBox.maxY).toBeCloseTo(0)
  })

  it('unionBox', () => {
    const b1 = elementBox(makeRect({ x: 1, y: 1 }, 2, 4))
    const b2 = elementBox(makeEllipse({ x: 0, y: 0 }, 2, 1))
    expect(unionBox([b1, b2])).toEqual({ minX: -2, minY: -1, maxX: 2, maxY: 3 })
    expect(unionBox([])).toBeNull()
  })

  it('hitTest rect sin relleno solo por el borde', () => {
    const r = makeRect({ x: 0, y: 0 }, 2, 2)
    expect(hitTest(r, { x: 0, y: 0 }, 0.1)).toBe(false)
    expect(hitTest(r, { x: 1.05, y: 0 }, 0.1)).toBe(true)
    expect(hitTest(r, { x: 1.5, y: 0 }, 0.1)).toBe(false)
  })

  it('hitTest rect con relleno por dentro', () => {
    const r = makeRect({ x: 0, y: 0 }, 2, 2)
    r.style.fill = '#ff0000'
    expect(hitTest(r, { x: 0, y: 0 }, 0.1)).toBe(true)
  })

  it('hitTest rect con texto por dentro', () => {
    const r = makeRect({ x: 0, y: 0 }, 2, 2)
    r.text = 'A'
    expect(hitTest(r, { x: 0, y: 0 }, 0.1)).toBe(true)
  })

  it('hitTest ellipse', () => {
    const e = makeEllipse({ x: 0, y: 0 }, 2, 1)
    expect(hitTest(e, { x: 2, y: 0 }, 0.1)).toBe(true)
    expect(hitTest(e, { x: 0, y: 0 }, 0.1)).toBe(false)
    e.style.fill = '#ff0000'
    expect(hitTest(e, { x: 0, y: 0 }, 0.1)).toBe(true)
    expect(hitTest(e, { x: 2.5, y: 0 }, 0.1)).toBe(false)
  })

  it('hitTopmost devuelve el de encima y salta ocultos y bloqueados', () => {
    const a = makeRect({ x: 0, y: 0 }, 2, 2)
    a.style.fill = '#ff0000'
    const b = makeRect({ x: 0, y: 0 }, 2, 2)
    b.style.fill = '#00ff00'

    expect(hitTopmost([a, b], { x: 0, y: 0 }, 0.1)).toBe(b)
    b.hidden = true
    expect(hitTopmost([a, b], { x: 0, y: 0 }, 0.1)).toBe(a)
    a.locked = true
    expect(hitTopmost([a, b], { x: 0, y: 0 }, 0.1)).toBeNull()
  })

  it('elementsInBox', () => {
    const a = makeRect({ x: 0, y: 0 }, 1, 1)
    const b = makeRect({ x: 5, y: 5 }, 1, 1)
    const box = boxFromPoints({ x: -1, y: -1 }, { x: 1, y: 1 })
    expect(elementsInBox([a, b], box)).toEqual([a])
  })

  it('translate mueve rect y texto sin error de coma flotante', () => {
    const r = makeRect({ x: 0.1, y: 0 }, 1, 1)
    translate(r, 0.2, -0.3)
    expect(r.center.x).toBe(0.3)
    expect(r.center.y).toBe(-0.3)

    const t = makeText({ x: 0, y: 0 }, 'hola')
    translate(t, 1, 2)
    expect(t.pos).toEqual({ x: 1, y: 2 })
  })

  it('round6 no devuelve -0', () => {
    expect(round6(-0.0000001)).toBe(0)
  })
})
