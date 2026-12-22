import { describe, expect, it } from 'vitest'
import { makeEllipse, makeRect, makeText } from './defaults'
import { fmtNum, geomFields, getGeom, MIN_SIDE_CM, parseNum, setGeom } from './props'
import { mixWhite, XCOLORS } from './palette'

describe('props', () => {
  it('geomFields por tipo', () => {
    expect(geomFields(makeRect({ x: 0, y: 0 }, 1, 1))).toEqual(['x', 'y', 'w', 'h', 'radius', 'rotate'])
    expect(geomFields(makeEllipse({ x: 0, y: 0 }, 1, 1))).toEqual(['x', 'y', 'w', 'h', 'rotate'])
    expect(geomFields(makeText({ x: 0, y: 0 }, 'a'))).toEqual(['x', 'y', 'rotate'])
  })

  it('getGeom: la elipse muestra el ancho total', () => {
    const e = makeEllipse({ x: 1, y: 2 }, 1.5, 0.5)
    expect(getGeom(e, 'w')).toBe(3)
    expect(getGeom(e, 'h')).toBe(1)
    expect(getGeom(e, 'y')).toBe(2)
  })

  it('setGeom rect: lado mínimo y radio limitado', () => {
    const r = makeRect({ x: 0, y: 0 }, 2, 1)
    setGeom(r, 'w', 0)
    expect(r.w).toBe(MIN_SIDE_CM)
    setGeom(r, 'w', 4)
    setGeom(r, 'radius', 3)
    expect(r.radius).toBe(0.5)
    setGeom(r, 'radius', -1)
    expect(r.radius).toBe(0)
    setGeom(r, 'radius', 0.4)
    setGeom(r, 'h', 0.5)
    expect(r.radius).toBe(0.25)
  })

  it('setGeom elipse y texto', () => {
    const e = makeEllipse({ x: 0, y: 0 }, 1, 1)
    setGeom(e, 'w', 5)
    expect(e.rx).toBe(2.5)
    setGeom(e, 'x', 0.1 + 0.2)
    expect(e.center.x).toBe(0.3)
    const t = makeText({ x: 0, y: 0 }, 'a')
    setGeom(t, 'y', -2)
    expect(t.pos.y).toBe(-2)
  })

  it('setGeom ignora NaN y campos que el tipo no tiene', () => {
    const t = makeText({ x: 1, y: 1 }, 'a')
    setGeom(t, 'w', 3)
    setGeom(t, 'x', NaN)
    expect(t.pos).toEqual({ x: 1, y: 1 })
    expect('w' in t).toBe(false)
    const e = makeEllipse({ x: 0, y: 0 }, 1, 1)
    setGeom(e, 'radius', 0.5)
    expect(e.rx).toBe(1)
  })

  it('fmtNum y parseNum', () => {
    expect(fmtNum(1.5)).toBe('1.5')
    expect(fmtNum(2)).toBe('2')
    expect(fmtNum(1 / 3)).toBe('0.333')
    expect(fmtNum(-0.0001)).toBe('0')
    expect(parseNum('1,25')).toBe(1.25)
    expect(parseNum(' -3 ')).toBe(-3)
    expect(parseNum('')).toBeNull()
    expect(parseNum('-')).toBeNull()
    expect(parseNum('abc')).toBeNull()
  })

  it('mixWhite como xcolor', () => {
    expect(mixWhite('#0000ff', 20)).toBe('#ccccff')
    expect(mixWhite('#ff0000', 50)).toBe('#ff8080')
    expect(mixWhite('#123456', 100)).toBe('#123456')
    expect(mixWhite('#123456', 0)).toBe('#ffffff')
    expect(XCOLORS.every((c) => /^#[0-9a-f]{6}$/.test(c.hex))).toBe(true)
  })
})
