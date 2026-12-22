import { describe, expect, it } from 'vitest'
import * as d from '@/model/defaults'
import type { Doc, Element } from '@/model/types'
import { parseDoc, serializeDoc } from './file'

const P = { x: 1, y: 2 }
const Q = { x: 3, y: -1 }

function sample(): Doc {
  const a = { ...d.makeRect(P, 2, 1), name: 'caja', rotate: 30, group: 'g1' }
  const b = { ...d.makeEllipse(Q, 2, 1), text: '$x$', locked: true }
  const axis = d.makeAxis(P, 6, 4)
  axis.plots.push(d.makePlot('data', 1), d.makePlot('param', 2), d.makeBars(3))
  axis.plots.push(d.makeBetween(axis.plots[0].id, '', 4))
  const elements: Element[] = [
    a,
    b,
    { ...d.makeText(P, 'Hola\nñ «»'), hidden: true },
    d.makeLine([P, Q, { x: 0, y: 0 }], true),
    d.makeCurve(P, Q),
    { ...d.makeConnector(a.id, b.id), route: 'bend left' },
    d.makeArc(P, 1),
    d.makeDot(P),
    d.makeGrid(P, 4, 3),
    { ...d.makeFunc(P), mode: 'param' },
    axis,
    { ...d.makeRaw(P, '\\pic {x};', 'pic', 'motivo', ['calc']), shift: Q }
  ]
  return {
    ...d.emptyDoc(),
    elements,
    settings: { gridStep: 0.5, snap: false, showGrid: false, decimals: 3, scale: 2, header: false }
  }
}
/** Los ids de los gráficos se renuevan al leer. */
const noPlotIds = (doc: Doc): unknown => ({
  ...doc,
  elements: doc.elements.map((e) =>
    e.type === 'axis'
      ? {
          ...e,
          plots: e.plots.map((p) => ({ ...p, id: '', a: p.a === '' ? '' : e.plots.findIndex((q) => q.id === p.a) }))
        }
      : e
  )
})
const file = (elements: unknown[], extra = {}): string =>
  JSON.stringify({ app: 'tikz-editor', version: 1, elements, ...extra })
const read = (elements: unknown[]): { elements: Element[]; skipped: number } => {
  const r = parseDoc(file(elements))
  if (!r.ok) throw new Error(r.error)
  return { elements: r.doc.elements, skipped: r.skipped }
}

describe('archivo .tikzdoc', () => {
  it('guardar y abrir devuelve el mismo dibujo, con todos los tipos', () => {
    const doc = sample()
    const r = parseDoc(serializeDoc(doc))
    expect(r.ok && r.skipped).toBe(0)
    expect(r.ok && noPlotIds(r.doc)).toEqual(noPlotIds(doc))
  })

  it('rechaza lo que no es un dibujo', () => {
    for (const s of ['', 'hola', '[]', '{}', 'null', '{"app":"otra","version":1,"elements":[]}'])
      expect(parseDoc(s).ok).toBe(false)
    const r = parseDoc(file([], { version: 2 }))
    expect(!r.ok && r.error).toContain('versión más nueva')
  })

  it('completa lo que falta y corrige lo que no vale', () => {
    const { elements, skipped } = read([
      { type: 'rect', center: P, w: -3, h: 'x', style: { stroke: 'rojo', dash: 'raro', opacity: 7 }, extra: 1 }
    ])
    expect(skipped).toBe(0)
    const el = elements[0]
    expect(el).toMatchObject({ type: 'rect', center: P, w: 0.01, h: 1, text: '' })
    expect(el.style).toEqual({ ...d.DEFAULT_STYLE })
    expect(el).not.toHaveProperty('extra')
    expect(el.id).not.toBe('')
  })

  it('descarta y cuenta lo que no se puede dibujar', () => {
    const { elements, skipped } = read([
      { type: 'nave', center: P },
      { type: 'rect', w: 1, h: 1 },
      { type: 'line', points: [P] },
      { type: 'connector', from: 'no', to: 'existe' },
      7,
      { type: 'dot', pos: P }
    ])
    expect(elements.map((e) => e.type)).toEqual(['dot'])
    expect(skipped).toBe(5)
  })

  it('no repite ids ni nombres', () => {
    const r = { type: 'rect', id: 'a', name: 'n', center: P, w: 1, h: 1 }
    const { elements } = read([r, r])
    expect(elements[0].id).toBe('a')
    expect(elements[1].id).not.toBe('a')
    expect(elements.map((e) => e.name)).toEqual(['n', undefined])
  })
})
