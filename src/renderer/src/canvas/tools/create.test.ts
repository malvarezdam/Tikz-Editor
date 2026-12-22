import { describe, expect, it } from 'vitest'
import { createFromDrag, isCreateTool } from './create'

describe('create', () => {
  it('isCreateTool', () => {
    expect(isCreateTool('rect')).toBe(true)
    expect(isCreateTool('ellipse')).toBe(true)
    expect(isCreateTool('select')).toBe(false)
    expect(isCreateTool('text')).toBe(false)
  })

  it('clic crea rect por defecto', () => {
    const el = createFromDrag('rect', { x: 1, y: 1 }, { x: 1.05, y: 1 })
    expect(el.type).toBe('rect')
    if (el.type === 'rect') {
      expect(el.center.x).toBeCloseTo(1)
      expect(el.center.y).toBeCloseTo(1)
      expect(el.w).toBeCloseTo(2)
      expect(el.h).toBeCloseTo(1)
    }
  })

  it('clic crea elipse por defecto', () => {
    const el = createFromDrag('ellipse', { x: 0, y: 0 }, { x: 0, y: 0 })
    expect(el.type).toBe('ellipse')
    if (el.type === 'ellipse') {
      expect(el.rx).toBeCloseTo(1)
      expect(el.ry).toBeCloseTo(0.5)
    }
  })

  it('arrastre en cualquier dirección', () => {
    const el = createFromDrag('rect', { x: 3, y: 2 }, { x: 1, y: -1 })
    expect(el.type).toBe('rect')
    if (el.type === 'rect') {
      expect(el.center.x).toBeCloseTo(2)
      expect(el.center.y).toBeCloseTo(0.5)
      expect(el.w).toBeCloseTo(2)
      expect(el.h).toBeCloseTo(3)
    }
  })

  it('arrastre de elipse usa semiejes', () => {
    const el = createFromDrag('ellipse', { x: 0, y: 0 }, { x: 4, y: 2 })
    expect(el.type).toBe('ellipse')
    if (el.type === 'ellipse') {
      expect(el.center.x).toBeCloseTo(2)
      expect(el.center.y).toBeCloseTo(1)
      expect(el.rx).toBeCloseTo(2)
      expect(el.ry).toBeCloseTo(1)
    }
  })

  it('arrastre plano respeta el lado mínimo', () => {
    const el = createFromDrag('rect', { x: 0, y: 0 }, { x: 3, y: 0 })
    expect(el.type).toBe('rect')
    if (el.type === 'rect') {
      expect(el.w).toBeCloseTo(3)
      expect(el.h).toBeCloseTo(0.25)
    }
  })
})
