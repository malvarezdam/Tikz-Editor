import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, DEFAULT_STYLE, emptyDoc, makeEllipse, makeRect, makeText } from './defaults'

describe('defaults', () => {
  it('makeRect crea un rect con valores por defecto', () => {
    const r = makeRect({ x: 1, y: 2 }, 3, 4)
    expect(r.type).toBe('rect')
    expect(r.center).toEqual({ x: 1, y: 2 })
    expect(r.w).toBe(3)
    expect(r.h).toBe(4)
    expect(r.radius).toBe(0)
    expect(r.text).toBe('')
    expect(r.style).toEqual(DEFAULT_STYLE)
    expect(r.id).toHaveLength(8)
  })

  it('makeRect usa valores absolutos', () => {
    const r = makeRect({ x: 0, y: 0 }, -2, -1)
    expect(r.w).toBe(2)
    expect(r.h).toBe(1)
  })

  it('cada elemento tiene su propia copia de estilo', () => {
    const a = makeRect({ x: 0, y: 0 }, 1, 1)
    const b = makeRect({ x: 0, y: 0 }, 1, 1)
    expect(a.style).not.toBe(b.style)
    expect(a.style).not.toBe(DEFAULT_STYLE)
    expect(a.id).not.toBe(b.id)
  })

  it('makeEllipse crea una elipse', () => {
    const e = makeEllipse({ x: 0, y: 0 }, -1, 0.5)
    expect(e.type).toBe('ellipse')
    expect(e.rx).toBe(1)
    expect(e.ry).toBe(0.5)
  })

  it('makeText no tiene borde', () => {
    const t = makeText({ x: 0, y: 0 }, 'hola')
    expect(t.style.stroke).toBeNull()
    expect(t.text).toBe('hola')
    expect(t.anchor).toBe('center')
  })

  it('emptyDoc', () => {
    const doc = emptyDoc()
    expect(doc.version).toBe(1)
    expect(doc.elements).toEqual([])
    expect(doc.settings).toEqual(DEFAULT_SETTINGS)
    expect(doc.settings).not.toBe(DEFAULT_SETTINGS)
  })

  it('no copia la referencia del punto', () => {
    const p = { x: 1, y: 1 }
    const r = makeRect(p, 1, 1)
    p.x = 5
    expect(r.center.x).toBe(1)
  })
})
