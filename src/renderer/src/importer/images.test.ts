import { describe, expect, it } from 'vitest'
import * as d from '@/model/defaults'
import type { Element } from '@/model/types'
import { parseDoc, serializeDoc } from '@/io/file'
import { texDocument } from '@/io/texdoc'
import { exportTikz } from '@/tikz/export'
import { importTikz } from './toModel'

const P = { x: 1, y: 2 }
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAAAkCAYAAAAAAAAA'
const images = (file: string) => (file.includes('foto') ? { data: PNG, ratio: 2 } : null)
const run = (code: string) => importTikz(code, { images })
const one = (code: string): Element => {
  const r = run(code)
  expect(r.raws).toEqual([])
  expect(r.elements).toHaveLength(1)
  return r.elements[0]
}
const reason = (code: string): string => run(code).raws[0]?.reason ?? ''
const doc = (elements: Element[]) => ({ ...d.emptyDoc(), elements })

function figures(): Element[] {
  const a = { ...d.makeImage(P, 4, 2, 'foto.png', PNG), name: 'im' }
  const b = { ...d.makeImage({ x: 8, y: 0 }, 3, 2, 'foto.png', PNG), keep: false, h: 3, rotate: 30 }
  const c = d.makeImage({ x: 0, y: -5 }, 2.5, 0, 'figs/otra', '')
  c.style = { ...c.style, stroke: '#ff0000', fill: '#ffffcc', lineWidth: 0.8, opacity: 0.5 }
  return [a, b, c, d.makeConnector(a.id, b.id)]
}

describe('exportar', () => {
  it('nodo sin margen, con el alto solo si hace falta', () => {
    const code = exportTikz(doc(figures()))
    expect(code).toContain('\\node[inner sep=0] (im) at (1,2) {\\includegraphics[width=4cm]{foto.png}};')
    expect(code).toContain(
      '\\node[inner sep=0, rotate=30] (n1) at (8,0) {\\includegraphics[width=3cm, height=3cm]{foto.png}};'
    )
    expect(code).toContain(
      '\\node[draw=red, fill=yellow!20, thick, opacity=0.5, inner sep=0] at (0,-5) {\\includegraphics[width=2.5cm]{figs/otra}};'
    )
    expect(code).toContain('\\draw[->] (im) -- (n1);')
  })

  it('exportar → importar → exportar da el mismo código', () => {
    const code = exportTikz(doc(figures()))
    const r = run(code)
    expect(r.raws).toEqual([])
    expect(r.missing).toEqual(['figs/otra'])
    expect(exportTikz(doc(r.elements))).toBe(code)
    expect(r.elements.filter((e) => e.type === 'image')).toHaveLength(3)
    expect(run(texDocument(doc(figures()))).raws).toEqual([])
  })

  it('guardar y abrir conserva la imagen; unos datos falsos se descartan', () => {
    const src = doc(figures())
    const r = parseDoc(serializeDoc(src))
    expect(r.ok && r.doc).toEqual(src)
    const bad = { ...d.makeImage(P, 4, 2, 'a}b', 'data:text/html;base64,AAAA'), h: 9 }
    const q = parseDoc(serializeDoc(doc([bad])))
    expect(q.ok && q.doc.elements[0]).toMatchObject({ data: '', ratio: 0, file: 'imagen', w: 4 })
  })
})

describe('importar', () => {
  it('tamaños: ancho, alto, los dos, dentro de una caja, escala y natural', () => {
    const size = (o: string): unknown => {
      const e = one(`\\node at (1,2) {\\includegraphics${o}{foto}};`)
      return e.type === 'image' && [e.w, e.h, e.keep, e.center.x, e.center.y]
    }
    expect(size('[width=4cm]')).toEqual([4, 2, true, 1, 2])
    expect(size('[height=40mm]')).toEqual([8, 4, true, 1, 2])
    expect(size('[width=4cm,height=4cm]')).toEqual([4, 4, false, 1, 2])
    expect(size('[width=4cm,height=1cm,keepaspectratio]')).toEqual([2, 1, true, 1, 2])
    // 72 píxeles a 72 ppp: una pulgada.
    expect(size('')).toEqual([2.54, 1.27, true, 1, 2])
    expect(size('[scale=0.5]')).toEqual([1.27, 0.635, true, 1, 2])
  })

  it('anclas, giros y opacidad', () => {
    expect(one('\\node[inner sep=0, anchor=south west] at (0,0) {\\includegraphics[width=4cm]{foto}};')).toMatchObject({
      center: { x: 2, y: 1 }
    })
    const e = one('\\node[rotate=10, opacity=.5] at (0,0) {\\includegraphics[width=4cm, angle=90]{foto.png}};')
    expect(e).toMatchObject({ rotate: 100, center: { x: 0, y: 0 }, style: { opacity: 0.5 } })
  })

  it('un marco con margen es una figura aparte, agrupada', () => {
    const r = run('\\node[draw, circle] (a) at (0,0) {\\includegraphics[width=2cm]{foto}};')
    expect(r.elements.map((e) => e.type)).toEqual(['ellipse', 'image'])
    expect(r.elements[0].name).toBe('a')
    expect(r.elements[0].group).toBe(r.elements[1].group)
    expect(one('\\node[draw, inner sep=0] at (0,0) {\\includegraphics[width=2cm]{foto}};').style.stroke).toBe('#000000')
  })

  it('una imagen que falta deja su hueco si se sabe dónde va; si no, queda el código', () => {
    const r = run('\\node at (1,2) {\\includegraphics[width=4cm]{x.jpg}};')
    expect(r.missing).toEqual(['x.jpg'])
    expect(r.elements[0]).toMatchObject({ type: 'image', data: '', file: 'x.jpg', w: 4, h: 3 })
    expect(reason('\\node[anchor=north] at (1,2) {\\includegraphics[width=4cm]{x}};')).toMatch(/no se sabe dónde/)
    expect(reason('\\node[draw] at (1,2) {\\includegraphics[width=4cm]{x}};')).toMatch(/su marco/)
    expect(reason('\\node at (1,2) {\\includegraphics[scale=2]{x}};')).toMatch(/no se conoce su tamaño/)
  })

  it('lo que no se admite queda como código', () => {
    const node = (o: string, extra = ''): string => reason(`\\node at (0,0) {\\includegraphics[${o}]{foto}${extra}};`)
    expect(node('width=.5\\textwidth')).toMatch(/depende del documento/)
    expect(node('width=3cm, trim=1 2 3 4, clip')).toMatch(/trim/)
    expect(node('angle=90, width=3cm')).toMatch(/angle/)
    expect(node('width=3cm', ' Pie')).toMatch(/junto a otro contenido/)
  })
})
