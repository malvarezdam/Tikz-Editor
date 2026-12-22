import { describe, expect, it } from 'vitest'
import type { Style } from '@/model/types'
import { DEFAULT_STYLE } from '@/model/defaults'
import { ColorNamer } from './color'
import { nodeStyle, pathStyle, strokeOptions } from './options'

const st = (patch: Partial<Style>): Style => ({ ...DEFAULT_STYLE, ...patch })

describe('options', () => {
  it('strokeOptions omite los valores por defecto', () => {
    expect(strokeOptions(st({}), 2)).toEqual([])
    expect(strokeOptions(st({ lineWidth: 0.8, dash: 'dashed' }), 2)).toEqual(['thick', 'dashed'])
    expect(strokeOptions(st({ lineWidth: 1, dash: 'dashdot' }), 2)).toEqual(['line width=1pt', 'dash dot'])
  })

  it('pathStyle: draw, fill y path', () => {
    const c = new ColorNamer()
    expect(pathStyle(st({}), c, 2)).toEqual({ cmd: '\\draw', opts: [] })
    expect(pathStyle(st({ stroke: '#ff0000', fill: '#ccccff', opacity: 0.5 }), c, 2)).toEqual({
      cmd: '\\draw',
      opts: ['red', 'fill=blue!20', 'opacity=0.5']
    })
    expect(pathStyle(st({ stroke: null, fill: '#00ff00', lineWidth: 2 }), c, 2)).toEqual({
      cmd: '\\fill',
      opts: ['green']
    })
    expect(pathStyle(st({ stroke: null, fill: null }), c, 2)).toEqual({ cmd: '\\path', opts: [] })
  })

  it('nodeStyle con forma y solo texto', () => {
    const c = new ColorNamer()
    expect(nodeStyle(st({ fill: '#ffff00' }), 'normalsize', true, c, 2)).toEqual(['draw', 'fill=yellow'])
    expect(nodeStyle(st({ stroke: '#0000ff', lineWidth: 1.6 }), 'small', true, c, 2)).toEqual([
      'draw=blue',
      'ultra thick',
      'font=\\small'
    ])
    expect(nodeStyle(st({ stroke: null, fill: null }), 'normalsize', true, c, 2)).toEqual([])
    expect(nodeStyle(st({ textColor: '#123456', opacity: 0.25 }), 'Large', false, c, 2)).toEqual([
      'text=c1',
      'font=\\Large',
      'opacity=0.25'
    ])
  })
})
