import { describe, expect, it } from 'vitest'
import { makeEllipse, makeRect, makeText } from '@/model/defaults'
import { applyBox, handlePoint, isHandle, isResizable, resizeBox } from './resize'

const B = { minX: 0, minY: 0, maxX: 4, maxY: 2 }

describe('resize', () => {
  it('handlePoint', () => {
    expect(handlePoint(B, 'nw')).toEqual({ x: 0, y: 2 })
    expect(handlePoint(B, 'se')).toEqual({ x: 4, y: 0 })
    expect(handlePoint(B, 'n')).toEqual({ x: 2, y: 2 })
    expect(handlePoint(B, 'w')).toEqual({ x: 0, y: 1 })
  })

  it('resizeBox esquina se', () => {
    expect(resizeBox(B, 'se', { x: 6, y: -1 })).toEqual({ minX: 0, minY: -1, maxX: 6, maxY: 2 })
  })

  it('resizeBox lado n solo cambia maxY', () => {
    expect(resizeBox(B, 'n', { x: 100, y: 3 })).toEqual({ minX: 0, minY: 0, maxX: 4, maxY: 3 })
  })

  it('resizeBox respeta el mínimo al cruzar', () => {
    expect(resizeBox(B, 'e', { x: -5, y: 0 }).maxX).toBe(0.25)
    expect(resizeBox(B, 's', { x: 0, y: 10 }).minY).toBe(1.75)
  })

  it('applyBox en rect y elipse', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    applyBox(r, { minX: 0, minY: 0, maxX: 4, maxY: 2 })
    expect(r.center).toEqual({ x: 2, y: 1 })
    expect(r.w).toBe(4)
    expect(r.h).toBe(2)

    const e = makeEllipse({ x: 0, y: 0 }, 1, 1)
    applyBox(e, { minX: 0, minY: 0, maxX: 4, maxY: 2 })
    expect(e.rx).toBe(2)
    expect(e.ry).toBe(1)
  })

  it('applyBox ignora texto e isResizable', () => {
    const t = makeText({ x: 0, y: 0 }, 'a')
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    applyBox(t, B)
    expect(t.pos).toEqual({ x: 0, y: 0 })
    expect(isResizable(t)).toBe(false)
    expect(isResizable(r)).toBe(true)
    expect(isHandle('ne')).toBe(true)
    expect(isHandle('x')).toBe(false)
  })
})
