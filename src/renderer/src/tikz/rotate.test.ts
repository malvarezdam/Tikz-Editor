import { describe, expect, it } from 'vitest'
import type { Element } from '@/model/types'
import { makeEllipse, makeRect, makeText } from '@/model/defaults'
import { ColorNamer } from './color'
import { elementCode, renderCode } from './nodes'

const code = (el: Element): string | null => {
  const c = elementCode(el, new ColorNamer(), 2)
  return c ? renderCode(c) : null
}

describe('exportar figuras giradas', () => {
  it('nodos: rotate=', () => {
    expect(code({ ...makeText({ x: 1, y: 0 }, 'A'), rotate: 90 })).toBe('\\node[rotate=90] at (1,0) {A};')
    expect(code({ ...makeRect({ x: 0, y: 0 }, 2, 1), text: 'B', rotate: -30 })).toBe(
      '\\node[draw, minimum width=2cm, minimum height=1cm, rotate=-30] at (0,0) {B};'
    )
  })

  it('caminos: rotate around su centro; el círculo no se gira', () => {
    expect(code({ ...makeRect({ x: 1, y: 1 }, 2, 1), rotate: 45 })).toBe(
      '\\draw[rotate around={45:(1,1)}] (0,0.5) rectangle (2,1.5);'
    )
    expect(code({ ...makeEllipse({ x: 0, y: 0 }, 2, 1), rotate: 30 })).toBe(
      '\\draw[rotate around={30:(0,0)}] (0,0) ellipse (2 and 1);'
    )
    expect(code({ ...makeEllipse({ x: 0, y: 0 }, 1, 1), rotate: 30 })).toBe('\\draw (0,0) circle (1);')
  })
})
