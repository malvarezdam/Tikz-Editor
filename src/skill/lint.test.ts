import { describe, expect, it } from 'vitest'
import { importTikz } from '@/importer/toModel'
import { lint } from './lint'

const check = (code: string): string[] => lint(importTikz(code).elements)

describe('repaso de una figura', () => {
  it('una figura limpia no da avisos', () => {
    expect(
      check(`\\node[draw] (a) at (0,0) {Uno}; \\node[draw] (b) at (3,0) {Dos}; \\draw[->] (a) -- node[above] {x} (b);`)
    ).toEqual([])
  })

  it('textos encimados y líneas que los cruzan', () => {
    expect(check('\\node at (0,0) {Presión}; \\node at (0.3,0.1) {Volumen};')[0]).toMatch(/^Textos encimados/)
    expect(check('\\node at (0,0) {Presión}; \\draw (-2,0) -- (2,0);')[0]).toMatch(/^Una línea atraviesa/)
    // Una caja rellena, dibujada después, tapa la línea.
    expect(check('\\draw (-2,0) -- (2,0); \\node[draw, fill=white] at (0,0) {Presión};')).toEqual([])
  })

  it('terminales', () => {
    const pics = '\\pic (R) at (0,0) {resistencia}; \\pic (C) at (4,0) {condensador};'
    expect(check(`${pics} \\draw (R-b) -- (C-a); \\draw (R-a) -- (-1,2) -- (5,2) -- (C-b);`)).toEqual([])
    expect(check(`${pics} \\draw (R-b) -- (C-a);`)).toEqual([
      'Terminales sin cable en R: a.',
      'Terminales sin cable en C: b.'
    ])
    expect(check('\\pic (M) at (0,0) {motor_cc}; \\draw (1.1,0) -- (3,0);')[0]).toMatch(
      /se queda a 0.1 cm del terminal M, b/
    )
  })

  it('figura demasiado ancha, y funciones con etiqueta', () => {
    expect(check('\\draw (0,0) -- (20,0);')[0]).toMatch(/20 cm de ancho/)
    expect(check('\\draw[domain=0:2] plot (\\x,{\\x^2}) node[right] {$f$};')).toEqual([])
  })
})
