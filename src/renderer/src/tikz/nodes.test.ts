import { describe, expect, it } from 'vitest'
import type { Element } from '@/model/types'
import { makeEllipse, makeRect, makeText } from '@/model/defaults'
import { ColorNamer } from './color'
import { elementCode, renderCode } from './nodes'

/** Línea de código de un elemento (sin estilos compartidos). */
const line = (el: Element): string | null => {
  const c = elementCode(el, new ColorNamer(), 2)
  return c ? renderCode(c) : null
}

describe('nodes', () => {
  it('rect sin texto → rectangle, con esquinas redondeadas', () => {
    const r = makeRect({ x: 1, y: 0.5 }, 2, 1)
    expect(line(r)).toBe('\\draw (0,0) rectangle (2,1);')
    r.radius = 0.25
    r.style.fill = '#ccccff'
    expect(line(r)).toBe('\\draw[fill=blue!20, rounded corners=0.25cm] (0,0) rectangle (2,1);')
  })

  it('elipse sin texto → circle o ellipse', () => {
    expect(line(makeEllipse({ x: 0, y: 0 }, 1, 1))).toBe('\\draw (0,0) circle (1);')
    expect(line(makeEllipse({ x: 1, y: -1 }, 1.5, 0.5))).toBe('\\draw (1,-1) ellipse (1.5 and 0.5);')
  })

  it('rect y elipse con texto → node', () => {
    const r = makeRect({ x: 0, y: 0 }, 3, 1)
    r.text = 'Hola 50%'
    expect(line(r)).toBe('\\node[draw, minimum width=3cm, minimum height=1cm] at (0,0) {Hola 50\\%};')
    const e = makeEllipse({ x: 2, y: 1 }, 1, 0.5)
    e.text = '$x^2$'
    e.name = 'n1'
    const code = elementCode(e, new ColorNamer(), 2)
    expect(code?.libs).toEqual(['shapes.geometric'])
    expect(code && renderCode(code)).toBe(
      '\\node[draw, ellipse, minimum width=2cm, minimum height=1cm] (n1) at (2,1) {$x^2$};'
    )
  })

  it('texto: anclaje, varias líneas y estilo compartido', () => {
    const t = makeText({ x: 0, y: 1 }, 'a\nb')
    t.anchor = 'west'
    t.fontSize = 'small'
    const code = elementCode(t, new ColorNamer(), 2)
    expect(code && renderCode(code)).toBe('\\node[font=\\small, anchor=west, align=center] at (0,1) {a \\\\ b};')
    expect(code && renderCode(code, 's1')).toBe('\\node[s1, anchor=west, align=center] at (0,1) {a \\\\ b};')
  })

  it('no se exporta: oculto, texto vacío, forma invisible', () => {
    const r = makeRect({ x: 0, y: 0 }, 1, 1)
    r.hidden = true
    expect(line(r)).toBeNull()
    expect(line(makeText({ x: 0, y: 0 }, '  '))).toBeNull()
    const inv = makeRect({ x: 0, y: 0 }, 1, 1)
    inv.style.stroke = null
    expect(line(inv)).toBeNull()
  })
})
