// Biblioteca de símbolos. Los terminales caen en múltiplos de 0,25 cm: con el imán, los cables llegan justos.
import { EN } from '../../../shared/en'
import type { Strokes } from './shape'

export interface SymbolDef {
  /** Nombre del `\pic` en TikZ. No se cambia: los dibujos guardados lo usan. */
  id: string
  name: string
  /** Otras palabras por las que se busca. */
  tags?: string
  /** Caja centrada en el (0,0), en cm. */
  w: number
  h: number
  /** Partes que se pueden rellenar (al fondo), solo trazo, y macizas (del color del trazo). */
  body?: Strokes
  draw?: Strokes
  solid?: Strokes
  /** Letras fijas: x, y, texto y, si no es el normal, tamaño. Siempre derechas y de tamaño fijo. */
  texts?: [number, number, string, ('tiny' | 'scriptsize' | 'footnotesize')?][]
  /** Terminales: el primero es el principal. */
  pins: Record<string, [number, number]>
}

export interface SymbolGroup {
  id: string
  name: string
  items: SymbolDef[]
}

type Rest = Partial<Omit<SymbolDef, 'id' | 'name'>>

const AB: SymbolDef['pins'] = { a: [-1, 0], b: [1, 0] }
/** Componente de dos terminales, de 2 cm. */
const two = (id: string, name: string, r: Rest): SymbolDef => ({ id, name, w: 2, h: 1, pins: AB, ...r })
/** Cables que llegan a un cuerpo que ocupa de -x a x. */
const leads = (x: number, y = x): string => `M-1 0 L${-x} 0 M${y} 0 L1 0`
/** Rayado de una superficie fija, por debajo de y = `y`. */
const hatch = (x0: number, x1: number, y: number): string => {
  const out = [`M${x0} ${y} L${x1} ${y}`]
  for (let x = x0 + 0.2; x <= x1 + 1e-9; x += 0.2)
    out.push(`M${x.toFixed(2)} ${y} L${(x - 0.15).toFixed(2)} ${y - 0.15}`)
  return out.join(' ')
}
const CELL = 'O0 0 .4'
const ROUND = 'O0 0 .5'
const SINE = 'M-.22 0 C-.12 .24 -.1 .24 0 0 C.1 -.24 .12 -.24 .22 0'
const SINE_LOW = 'M-.16 -.26 C-.09 -.12 -.07 -.12 0 -.26 C.07 -.4 .09 -.4 .16 -.26'
const DC_LOW = 'M-.16 -.2 L.16 -.2 M-.16 -.28 L-.06 -.28 M.06 -.28 L.16 -.28'

const circuits: SymbolDef[] = [
  two('resistencia', 'Resistencia', {
    tags: 'resistor',
    h: 0.5,
    draw: 'M-1 0 L-.5 0 L-.42 .15 L-.25 -.15 L-.08 .15 L.08 -.15 L.25 .15 L.42 -.15 L.5 0 L1 0'
  }),
  two('impedancia', 'Resistencia (IEC)', {
    tags: 'impedancia resistor',
    h: 0.5,
    body: 'R-.5 -.2 .5 .2',
    draw: leads(0.5)
  }),
  {
    id: 'potenciometro',
    name: 'Potenciómetro',
    tags: 'resistencia variable',
    w: 2,
    h: 1,
    draw: 'M-1 0 L-.5 0 L-.42 .15 L-.25 -.15 L-.08 .15 L.08 -.15 L.25 .15 L.42 -.15 L.5 0 L1 0 M0 .5 L0 .3',
    solid: 'M0 .12 L-.07 .32 L.07 .32 Z',
    pins: { ...AB, c: [0, 0.5] }
  },
  two('resistencia_variable', 'Resistencia variable', {
    tags: 'reostato resistor',
    draw: 'M-1 0 L-.5 0 L-.42 .15 L-.25 -.15 L-.08 .15 L.08 -.15 L.25 .15 L.42 -.15 L.5 0 L1 0 M-.25 -.35 L.18 .3',
    solid: 'M.25 .4 L.08 .27 L.2 .19 Z'
  }),
  two('condensador', 'Condensador', {
    tags: 'capacitor',
    draw: `${leads(0.08)} M-.08 -.3 L-.08 .3 M.08 -.3 L.08 .3`
  }),
  two('electrolitico', 'Condensador polarizado', {
    tags: 'capacitor electrolitico',
    draw: `${leads(0.08)} M-.08 -.3 L-.08 .3 M.17 .3 C.05 .12 .05 -.12 .17 -.3 M-.35 .2 L-.19 .2 M-.27 .12 L-.27 .28`
  }),
  two('condensador_variable', 'Condensador variable', {
    tags: 'capacitor',
    draw: `${leads(0.08)} M-.08 -.3 L-.08 .3 M.08 -.3 L.08 .3 M-.3 -.35 L.23 .3`,
    solid: 'M.31 .4 L.13 .29 L.24 .2 Z'
  }),
  two('bobina', 'Bobina', {
    tags: 'inductor inductancia',
    h: 0.5,
    draw: 'M-1 0 L-.6 0 A180 0 .15 A180 0 .15 A180 0 .15 A180 0 .15 L1 0'
  }),
  two('diodo', 'Diodo', { h: 0.5, body: 'M-.2 .22 L-.2 -.22 L.2 0 Z', draw: `${leads(0.2)} M.2 .22 L.2 -.22` }),
  two('led', 'LED', {
    tags: 'diodo luz',
    body: 'M-.2 .22 L-.2 -.22 L.2 0 Z',
    draw: `${leads(0.2)} M.2 .22 L.2 -.22 M0 .22 L.14 .4 M.16 .22 L.3 .4`,
    solid: 'M.2 .48 L.09 .42 L.18 .35 Z M.36 .48 L.25 .42 L.34 .35 Z'
  }),
  two('zener', 'Diodo Zener', {
    h: 0.6,
    body: 'M-.2 .22 L-.2 -.22 L.2 0 Z',
    draw: `${leads(0.2)} M.1 -.29 L.2 -.22 L.2 .22 L.3 .29`
  }),
  two('schottky', 'Diodo Schottky', {
    h: 0.6,
    body: 'M-.2 .22 L-.2 -.22 L.2 0 Z',
    draw: `${leads(0.2)} M.3 .14 L.3 .22 L.2 .22 L.2 -.22 L.1 -.22 L.1 -.14`
  }),
  two('pila', 'Pila', {
    tags: 'bateria fuente',
    draw: `${leads(0.07)} M-.07 -.3 L-.07 .3 M.07 -.15 L.07 .15 M-.35 .2 L-.19 .2 M-.27 .12 L-.27 .28`
  }),
  two('bateria', 'Batería', {
    tags: 'pila fuente',
    draw: `${leads(0.24)} M-.24 -.3 L-.24 .3 M-.08 -.15 L-.08 .15 M.08 -.3 L.08 .3 M.24 -.15 L.24 .15 M-.5 .2 L-.34 .2 M-.42 .12 L-.42 .28`
  }),
  two('fuente_tension', 'Fuente de tensión', {
    tags: 'voltaje generador continua',
    body: CELL,
    draw: leads(0.4),
    texts: [
      [-0.2, 0, '$+$', 'scriptsize'],
      [0.2, 0, '$-$', 'scriptsize']
    ]
  }),
  two('fuente_corriente', 'Fuente de corriente', {
    tags: 'intensidad',
    body: CELL,
    draw: `${leads(0.4)} M-.27 0 L.12 0`,
    solid: 'M.28 0 L.08 .09 L.08 -.09 Z'
  }),
  two('fuente_tension_iec', 'Fuente de tensión (IEC)', { tags: 'voltaje europea', body: CELL, draw: 'M-1 0 L1 0' }),
  two('fuente_corriente_iec', 'Fuente de corriente (IEC)', {
    tags: 'intensidad europea',
    body: CELL,
    draw: `${leads(0.4)} M0 -.4 L0 .4`
  }),
  two('fuente_alterna', 'Fuente alterna', { tags: 'ac senoidal', body: CELL, draw: `${leads(0.4)} ${SINE}` }),
  two('fuente_dependiente', 'Fuente dependiente', {
    tags: 'controlada rombo',
    body: 'M-.45 0 L0 .4 L.45 0 L0 -.4 Z',
    draw: leads(0.45),
    texts: [
      [-0.2, 0, '$+$', 'scriptsize'],
      [0.2, 0, '$-$', 'scriptsize']
    ]
  }),
  two('corriente_dependiente', 'Fuente de corriente dependiente', {
    tags: 'controlada rombo intensidad',
    body: 'M-.45 0 L0 .4 L.45 0 L0 -.4 Z',
    draw: `${leads(0.45)} M-.27 0 L.12 0`,
    solid: 'M.28 0 L.08 .09 L.08 -.09 Z'
  }),
  {
    id: 'alimentacion',
    name: 'Alimentación',
    tags: 'vcc vdd positivo',
    w: 0.5,
    h: 0.5,
    draw: 'M0 -.25 L0 .25 M-.15 .05 L0 .25 L.15 .05',
    pins: { a: [0, -0.25] }
  },
  {
    id: 'tierra',
    name: 'Tierra',
    tags: 'masa ground gnd',
    w: 1,
    h: 1,
    draw: 'M0 .5 L0 0 M-.4 0 L.4 0 M-.25 -.14 L.25 -.14 M-.1 -.28 L.1 -.28',
    pins: { a: [0, 0.5] }
  },
  two('interruptor', 'Interruptor abierto', {
    tags: 'switch llave',
    draw: `${leads(0.4)} M-.4 0 L.34 .3`,
    solid: 'O-.4 0 .05 O.4 0 .05'
  }),
  two('interruptor_cerrado', 'Interruptor cerrado', {
    tags: 'switch llave',
    h: 0.5,
    draw: 'M-1 0 L1 0',
    solid: 'O-.4 0 .05 O.4 0 .05'
  }),
  two('pulsador', 'Pulsador', {
    tags: 'boton push',
    draw: `${leads(0.3)} M-.4 .15 L.4 .15 M0 .15 L0 .4 M-.12 .4 L.12 .4`,
    solid: 'O-.3 0 .05 O.3 0 .05'
  }),
  {
    id: 'conmutador',
    name: 'Conmutador',
    tags: 'switch spdt',
    w: 2,
    h: 1,
    draw: 'M-1 0 L-.4 0 L.37 .22 M.4 .25 L1 .25 M.4 -.25 L1 -.25',
    solid: 'O-.4 0 .05 O.4 .25 .05 O.4 -.25 .05',
    pins: { a: [-1, 0], b: [1, 0.25], c: [1, -0.25] }
  },
  two('fusible', 'Fusible', { h: 0.5, body: 'R-.4 -.14 .4 .14', draw: 'M-1 0 L1 0' }),
  two('bombilla', 'Bombilla', {
    tags: 'lampara luz foco',
    body: 'O0 0 .35',
    draw: `${leads(0.35)} M-.247 -.247 L.247 .247 M-.247 .247 L.247 -.247`
  }),
  two('voltimetro', 'Voltímetro', { tags: 'medidor tension', body: CELL, draw: leads(0.4), texts: [[0, 0, 'V']] }),
  two('amperimetro', 'Amperímetro', { tags: 'medidor corriente', body: CELL, draw: leads(0.4), texts: [[0, 0, 'A']] }),
  two('ohmimetro', 'Óhmetro', {
    tags: 'medidor resistencia',
    body: CELL,
    draw: leads(0.4),
    texts: [[0, 0, '$\\Omega$']]
  }),
  {
    id: 'transformador',
    name: 'Transformador',
    tags: 'bobinas trafo',
    w: 2,
    h: 1.25,
    draw:
      'M-1 .5 L-.25 .5 A90 -90 .125 A90 -90 .125 A90 -90 .125 A90 -90 .125 L-1 -.5 ' +
      'M1 .5 L.25 .5 A90 270 .125 A90 270 .125 A90 270 .125 A90 270 .125 L1 -.5 M-.04 .55 L-.04 -.55 M.04 .55 L.04 -.55',
    pins: { a: [-1, 0.5], b: [-1, -0.5], c: [1, 0.5], d: [1, -0.5] }
  },
  {
    id: 'npn',
    name: 'Transistor NPN',
    tags: 'bjt bipolar',
    w: 1,
    h: 1.5,
    draw: 'M-.5 0 L0 0 M0 -.35 L0 .35 M0 .15 L.5 .45 L.5 .75 M0 -.15 L.5 -.45 L.5 -.75',
    solid: 'M.45 -.42 L.34 -.273 L.268 -.393 Z',
    pins: { b: [-0.5, 0], c: [0.5, 0.75], e: [0.5, -0.75] }
  },
  {
    id: 'pnp',
    name: 'Transistor PNP',
    tags: 'bjt bipolar',
    w: 1,
    h: 1.5,
    draw: 'M-.5 0 L0 0 M0 -.35 L0 .35 M0 .15 L.5 .45 L.5 .75 M0 -.15 L.5 -.45 L.5 -.75',
    solid: 'M.05 -.18 L.232 -.207 L.16 -.327 Z',
    pins: { b: [-0.5, 0], c: [0.5, 0.75], e: [0.5, -0.75] }
  },
  {
    id: 'nmos',
    name: 'MOSFET canal N',
    tags: 'transistor fet',
    w: 1,
    h: 1.5,
    draw: 'M-.5 0 L-.1 0 M-.1 -.3 L-.1 .3 M.05 -.35 L.05 .35 M.05 .25 L.5 .25 L.5 .75 M.05 -.25 L.5 -.25 L.5 -.75',
    solid: 'M.42 -.25 L.24 -.17 L.24 -.33 Z',
    pins: { g: [-0.5, 0], d: [0.5, 0.75], s: [0.5, -0.75] }
  },
  {
    id: 'pmos',
    name: 'MOSFET canal P',
    tags: 'transistor fet',
    w: 1,
    h: 1.5,
    draw: 'M-.5 0 L-.1 0 M-.1 -.3 L-.1 .3 M.05 -.35 L.05 .35 M.05 .25 L.5 .25 L.5 .75 M.05 -.25 L.5 -.25 L.5 -.75',
    solid: 'M.1 -.25 L.28 -.17 L.28 -.33 Z',
    pins: { g: [-0.5, 0], d: [0.5, 0.75], s: [0.5, -0.75] }
  },
  {
    id: 'operacional',
    name: 'Amplificador operacional',
    tags: 'opamp',
    w: 2,
    h: 1.5,
    body: 'M-.75 .75 L-.75 -.75 L.75 0 Z',
    draw: 'M-1 .5 L-.75 .5 M-1 -.5 L-.75 -.5 M.75 0 L1 0',
    texts: [
      [-0.57, 0.45, '$-$', 'scriptsize'],
      [-0.57, -0.45, '$+$', 'scriptsize']
    ],
    pins: { menos: [-1, 0.5], mas: [-1, -0.5], out: [1, 0] }
  }
]

const AND = 'M-.5 -.4 L-.5 .4 L0 .4 A90 -90 .4 Z'
const OR = 'M-.55 -.4 C-.35 -.15 -.35 .15 -.55 .4 L-.15 .4 C.15 .4 .35 .2 .5 0 C.35 -.2 .15 -.4 -.15 -.4 Z'
const OR_BACK = 'M-.67 -.4 C-.47 -.15 -.47 .15 -.67 .4'
const BUFFER = 'M-.4 .35 L-.4 -.35 L.3 0 Z'
const inputs = (x: number, mid?: number): string =>
  `M-1 .25 L${x} .25 M-1 -.25 L${x} -.25${mid === undefined ? '' : ` M-1 0 L${mid} 0`}`
const IN2: SymbolDef['pins'] = { a: [-1, 0.25], b: [-1, -0.25], out: [1, 0] }
const IN3: SymbolDef['pins'] = { a: [-1, 0.25], b: [-1, 0], c: [-1, -0.25], out: [1, 0] }
const gate = (id: string, name: string, body: string, draw: string, pins = IN2): SymbolDef => ({
  id,
  name,
  tags: 'puerta logica compuerta',
  w: 2,
  h: 1,
  body,
  draw,
  pins
})
const flip = (
  id: string,
  name: string,
  texts: SymbolDef['texts'],
  draw: string,
  pins: SymbolDef['pins']
): SymbolDef => ({
  id,
  name,
  tags: 'flip flop memoria secuencial',
  w: 2,
  h: 1.5,
  body: 'R-.5 -.75 .5 .75',
  draw: `M.5 .5 L1 .5 M.5 -.5 L1 -.5 ${draw}`,
  texts: [...texts!, [0.3, 0.5, '$Q$', 'scriptsize'], [0.3, -0.5, '$\\overline{Q}$', 'scriptsize']],
  pins: { ...pins, q: [1, 0.5], qn: [1, -0.5] }
})

const logic: SymbolDef[] = [
  gate('and', 'AND', AND, `${inputs(-0.5)} M.4 0 L1 0`),
  gate('or', 'OR', OR, `${inputs(-0.452)} M.5 0 L1 0`),
  gate('not', 'NOT', `${BUFFER} O.37 0 .07`, 'M-1 0 L-.4 0 M.44 0 L1 0', { a: [-1, 0], out: [1, 0] }),
  gate('nand', 'NAND', `${AND} O.47 0 .07`, `${inputs(-0.5)} M.54 0 L1 0`),
  gate('nor', 'NOR', `${OR} O.57 0 .07`, `${inputs(-0.452)} M.64 0 L1 0`),
  gate('xor', 'XOR', OR, `${OR_BACK} ${inputs(-0.572)} M.5 0 L1 0`),
  gate('xnor', 'XNOR', `${OR} O.57 0 .07`, `${OR_BACK} ${inputs(-0.572)} M.64 0 L1 0`),
  gate('buffer', 'Buffer', BUFFER, 'M-1 0 L-.4 0 M.3 0 L1 0', { a: [-1, 0], out: [1, 0] }),
  gate('and3', 'AND de 3 entradas', AND, `${inputs(-0.5, -0.5)} M.4 0 L1 0`, IN3),
  gate('or3', 'OR de 3 entradas', OR, `${inputs(-0.452, -0.4)} M.5 0 L1 0`, IN3),
  flip(
    'biestable_d',
    'Biestable D',
    [[-0.3, 0.5, '$D$', 'scriptsize']],
    'M-1 .5 L-.5 .5 M-1 -.5 L-.5 -.5 M-.5 -.4 L-.33 -.5 L-.5 -.6',
    { d: [-1, 0.5], clk: [-1, -0.5] }
  ),
  flip(
    'biestable_jk',
    'Biestable JK',
    [
      [-0.3, 0.5, '$J$', 'scriptsize'],
      [-0.3, -0.5, '$K$', 'scriptsize']
    ],
    'M-1 .5 L-.5 .5 M-1 0 L-.5 0 M-1 -.5 L-.5 -.5 M-.5 .1 L-.33 0 L-.5 -.1',
    { j: [-1, 0.5], clk: [-1, 0], k: [-1, -0.5] }
  ),
  flip(
    'biestable_sr',
    'Biestable SR',
    [
      [-0.3, 0.5, '$S$', 'scriptsize'],
      [-0.3, -0.5, '$R$', 'scriptsize']
    ],
    'M-1 .5 L-.5 .5 M-1 -.5 L-.5 -.5',
    { s: [-1, 0.5], r: [-1, -0.5] }
  ),
  {
    id: 'multiplexor',
    name: 'Multiplexor 4 a 1',
    tags: 'mux selector',
    w: 2,
    h: 2,
    body: 'M-.5 1 L-.5 -1 L.5 -.5 L.5 .5 Z',
    draw: 'M-1 .75 L-.5 .75 M-1 .25 L-.5 .25 M-1 -.25 L-.5 -.25 M-1 -.75 L-.5 -.75 M.5 0 L1 0 M0 -.75 L0 -1',
    texts: [[0, 0, 'MUX', 'scriptsize']],
    pins: { a: [-1, 0.75], b: [-1, 0.25], c: [-1, -0.25], d: [-1, -0.75], out: [1, 0], sel: [0, -1] }
  },
  {
    id: 'integrado',
    name: 'Circuito integrado',
    tags: 'chip dip bloque patas',
    w: 2,
    h: 2,
    body: 'R-.5 -1 .5 1',
    draw:
      'M-1 .75 L-.5 .75 M-1 .25 L-.5 .25 M-1 -.25 L-.5 -.25 M-1 -.75 L-.5 -.75 ' +
      'M1 .75 L.5 .75 M1 .25 L.5 .25 M1 -.25 L.5 -.25 M1 -.75 L.5 -.75 M-.12 1 A180 360 .12',
    pins: {
      p1: [-1, 0.75],
      p2: [-1, 0.25],
      p3: [-1, -0.25],
      p4: [-1, -0.75],
      p5: [1, -0.75],
      p6: [1, -0.25],
      p7: [1, 0.25],
      p8: [1, 0.75]
    }
  }
]

const spin = (id: string, name: string, letter: string, low: string, tags: string): SymbolDef =>
  two(id, name, {
    tags: `maquina ${tags}`,
    body: ROUND,
    draw: `${leads(0.5)}${low === '' ? '' : ` ${low}`}`,
    texts: [[0, low === '' ? 0 : 0.1, letter]]
  })

const machines: SymbolDef[] = [
  spin('motor', 'Motor', 'M', '', 'electrico'),
  spin('motor_cc', 'Motor de continua', 'M', DC_LOW, 'electrico dc'),
  spin('motor_ca', 'Motor de alterna', 'M', SINE_LOW, 'electrico ac'),
  {
    id: 'motor_trifasico',
    name: 'Motor trifásico',
    tags: 'maquina electrico induccion',
    w: 1.5,
    h: 2,
    body: 'O0 0 .6',
    draw: 'M-.5 1 L-.5 .332 M0 1 L0 .6 M.5 1 L.5 .332',
    texts: [
      [0, 0.12, 'M'],
      [0, -0.25, '$3\\sim$', 'scriptsize']
    ],
    pins: { u: [-0.5, 1], v: [0, 1], w: [0.5, 1] }
  },
  spin('generador', 'Generador', 'G', '', 'electrico dinamo'),
  spin('generador_cc', 'Generador de continua', 'G', DC_LOW, 'electrico dinamo dc'),
  spin('alternador', 'Alternador', 'G', SINE_LOW, 'electrico generador ac'),
  two('trafo', 'Transformador (unifilar)', {
    tags: 'transformador maquina',
    body: 'O-.2 0 .35 O.2 0 .35',
    draw: `${leads(0.55)} O-.2 0 .35`
  }),
  two('bobina_rele', 'Bobina de relé', { tags: 'contactor mando', body: 'R-.25 -.4 .25 .4', draw: leads(0.25) }),
  two('contacto_na', 'Contacto abierto (NA)', {
    tags: 'contactor rele escalera mando',
    draw: `${leads(0.12)} M-.12 -.3 L-.12 .3 M.12 -.3 L.12 .3`
  }),
  two('contacto_nc', 'Contacto cerrado (NC)', {
    tags: 'contactor rele escalera mando',
    draw: `${leads(0.12)} M-.12 -.3 L-.12 .3 M.12 -.3 L.12 .3 M-.25 -.3 L.25 .3`
  }),
  two('bomba', 'Bomba', {
    tags: 'hidraulica maquina fluido',
    body: ROUND,
    draw: `${leads(0.5)} M-.25 .433 L.5 0 L-.25 -.433`
  }),
  two('compresor', 'Compresor', {
    tags: 'maquina gas termica',
    body: ROUND,
    draw: `${leads(0.5)} M-.3 .4 L.458 .2 M-.3 -.4 L.458 -.2`
  }),
  two('turbina', 'Turbina', {
    tags: 'maquina vapor termica',
    body: 'M-.4 .2 L.4 .5 L.4 -.5 L-.4 -.2 Z',
    draw: leads(0.4)
  }),
  two('intercambiador', 'Intercambiador de calor', {
    tags: 'termica caldera condensador',
    body: ROUND,
    draw: 'M-1 0 L-.3 0 L-.12 .25 L.12 -.25 L.3 0 L1 0'
  }),
  two('valvula', 'Válvula', {
    tags: 'hidraulica fluido llave',
    body: 'M-.35 .25 L-.35 -.25 L.35 .25 L.35 -.25 Z',
    draw: leads(0.35)
  }),
  {
    id: 'deposito',
    name: 'Depósito',
    tags: 'tanque hidraulica',
    w: 1,
    h: 2,
    body: 'M-.5 .6 C-.5 1.133 .5 1.133 .5 .6 L.5 -.6 C.5 -1.133 -.5 -1.133 -.5 -.6 Z',
    pins: { a: [0, 1], b: [0, -1], l: [-0.5, 0], r: [0.5, 0] }
  },
  {
    id: 'manometro',
    name: 'Manómetro',
    tags: 'medidor presion',
    w: 1,
    h: 1.5,
    body: 'O0 .25 .4',
    draw: 'M0 -.75 L0 -.15 M0 .25 L.2 .45',
    solid: 'O0 .25 .05',
    pins: { a: [0, -0.75] }
  }
]

/** Rueda dentada de `n` dientes entre los radios `r` y `R`. */
function gearPath(n: number, r: number, R: number): string {
  const out: string[] = []
  const at = (deg: number, q: number): string => {
    const t = (deg / 180) * Math.PI
    return `${(q * Math.cos(t)).toFixed(3)} ${(q * Math.sin(t)).toFixed(3)}`
  }
  const step = 360 / n
  for (let i = 0; i < n; i++) {
    const a = i * step
    for (const [d, q] of [
      [-0.3, r],
      [-0.17, R],
      [0.17, R],
      [0.3, r]
    ])
      out.push(`${out.length === 0 ? 'M' : 'L'}${at(a + d * step, q)}`)
  }
  return `${out.join(' ')} Z`
}

const mechanics: SymbolDef[] = [
  two('muelle', 'Muelle', {
    tags: 'resorte spring',
    h: 0.5,
    draw: 'M-1 0 L-.7 0 L-.6 .2 L-.4 -.2 L-.2 .2 L0 -.2 L.2 .2 L.4 -.2 L.6 .2 L.7 0 L1 0'
  }),
  two('amortiguador', 'Amortiguador', {
    tags: 'damper',
    draw: 'M-1 0 L-.3 0 M.4 .25 L-.3 .25 L-.3 -.25 L.4 -.25 M.05 -.2 L.05 .2 M.05 0 L1 0'
  }),
  {
    id: 'masa',
    name: 'Masa (bloque)',
    tags: 'cuerpo caja',
    w: 1.5,
    h: 1,
    body: 'R-.75 -.5 .75 .5',
    pins: { l: [-0.75, 0], r: [0.75, 0], t: [0, 0.5], b: [0, -0.5], c: [0, 0] }
  },
  {
    id: 'carro',
    name: 'Carro',
    tags: 'vehiculo ruedas masa',
    w: 1.5,
    h: 1,
    body: 'R-.75 -.25 .75 .5 O-.4 -.375 .125 O.4 -.375 .125',
    pins: { l: [-0.75, 0], r: [0.75, 0], t: [0, 0.5], c: [0, 0] }
  },
  {
    id: 'suelo',
    name: 'Suelo o pared',
    tags: 'fijo soporte techo empotrado',
    w: 2,
    h: 0.5,
    draw: hatch(-1, 1, 0),
    pins: { a: [0, 0], b: [-1, 0], c: [1, 0] }
  },
  {
    id: 'apoyo_fijo',
    name: 'Apoyo fijo',
    tags: 'soporte viga articulacion',
    w: 1,
    h: 1,
    body: 'M0 .5 L-.35 -.1 L.35 -.1 Z O0 .44 .06',
    draw: hatch(-0.5, 0.5, -0.1),
    pins: { a: [0, 0.5] }
  },
  {
    id: 'apoyo_movil',
    name: 'Apoyo móvil',
    tags: 'soporte viga rodillo',
    w: 1,
    h: 1,
    body: 'M0 .5 L-.35 -.1 L.35 -.1 Z O0 .44 .06 O-.2 -.19 .09 O.2 -.19 .09',
    draw: hatch(-0.5, 0.5, -0.28),
    pins: { a: [0, 0.5] }
  },
  {
    id: 'polea',
    name: 'Polea',
    tags: 'maquina simple',
    w: 1,
    h: 2,
    body: 'O0 0 .5',
    draw: 'M0 1 L0 0',
    solid: 'O0 0 .06',
    pins: { t: [0, 1], l: [-0.5, 0], r: [0.5, 0], c: [0, 0] }
  },
  {
    id: 'palanca',
    name: 'Palanca',
    tags: 'maquina simple balancin',
    w: 3,
    h: 1,
    body: 'R-1.5 0 1.5 .1 M0 0 L-.25 -.5 L.25 -.5 Z',
    pins: { l: [-1.5, 0], r: [1.5, 0], c: [0, 0] }
  },
  {
    id: 'plano_inclinado',
    name: 'Plano inclinado',
    tags: 'maquina simple cuña rampa',
    w: 2,
    h: 1,
    body: 'M-1 -.5 L1 -.5 L1 .5 Z',
    draw: 'M-.5 -.5 A0 26.565 .5',
    pins: { a: [-1, -0.5], b: [1, -0.5], c: [1, 0.5], m: [0, 0] }
  },
  {
    id: 'engranaje',
    name: 'Engranaje',
    tags: 'rueda dentada',
    w: 1,
    h: 1,
    body: `${gearPath(12, 0.39, 0.5)} O0 0 .12`,
    pins: { c: [0, 0] }
  },
  {
    id: 'correa',
    name: 'Poleas con correa',
    tags: 'transmision',
    w: 2.5,
    h: 1,
    body: 'O-.75 0 .5 O.75 0 .25',
    draw: 'M-.667 .493 L.792 .247 M-.667 -.493 L.792 -.247',
    solid: 'O-.75 0 .05 O.75 0 .05',
    pins: { a: [-0.75, 0], b: [0.75, 0] }
  },
  {
    id: 'piston',
    name: 'Pistón',
    tags: 'cilindro hidraulico neumatico',
    w: 2,
    h: 1,
    body: 'R-.2 -.4 0 .4',
    draw: 'M.5 .4 L-1 .4 L-1 -.4 L.5 -.4 M0 0 L1 0',
    pins: { b: [1, 0], a: [-1, 0] }
  },
  {
    id: 'pendulo',
    name: 'Péndulo',
    tags: 'oscilador',
    w: 1.5,
    h: 2,
    draw: 'M0 1 L.5 -.75 M0 1 L0 -.8',
    body: 'O.5 -.75 .15',
    solid: 'O0 .96 .04',
    pins: { a: [0, 1], b: [0.5, -0.75] }
  }
]

const optics: SymbolDef[] = [
  {
    id: 'lente_convergente',
    name: 'Lente convergente',
    tags: 'convexa',
    w: 0.5,
    h: 2,
    body: 'M0 1 C.25 .5 .25 -.5 0 -1 C-.25 -.5 -.25 .5 0 1 Z',
    pins: { c: [0, 0], t: [0, 1], b: [0, -1] }
  },
  {
    id: 'lente_divergente',
    name: 'Lente divergente',
    tags: 'concava',
    w: 0.5,
    h: 2,
    body: 'M-.25 1 L.25 1 C.05 .4 .05 -.4 .25 -1 L-.25 -1 C-.05 -.4 -.05 .4 -.25 1 Z',
    pins: { c: [0, 0], t: [0, 1], b: [0, -1] }
  },
  {
    id: 'espejo_concavo',
    name: 'Espejo cóncavo',
    tags: 'curvo',
    w: 0.5,
    h: 2,
    draw: 'M-.25 1 C.09 .4 .09 -.4 -.25 -1 M.03 0 L.17 .1 M-.01 .4 L.13 .5 M-.13 .77 L.02 .87 M-.01 -.4 L.13 -.3 M-.13 -.77 L.02 -.67',
    pins: { c: [0, 0], t: [-0.25, 1], b: [-0.25, -1] }
  },
  {
    id: 'prisma',
    name: 'Prisma',
    tags: 'dispersion',
    w: 1.5,
    h: 1.25,
    body: 'M-.75 -.625 L.75 -.625 L0 .625 Z',
    pins: { c: [0, 0], l: [-0.375, 0], r: [0.375, 0] }
  },
  {
    id: 'laser',
    name: 'Láser',
    tags: 'fuente luz',
    w: 2,
    h: 0.5,
    body: 'R-1 -.25 .5 .25 R.5 -.12 .7 .12',
    draw: 'M.7 0 L1 0',
    texts: [[-0.25, 0, 'LASER', 'scriptsize']],
    pins: { out: [1, 0] }
  }
]

export const SYMBOL_GROUPS: SymbolGroup[] = [
  { id: 'circuitos', name: 'Circuitos', items: circuits },
  { id: 'logica', name: 'Puertas lógicas', items: logic },
  { id: 'maquinas', name: 'Máquinas', items: machines },
  { id: 'mecanica', name: 'Mecánica', items: mechanics },
  { id: 'optica', name: 'Óptica', items: optics }
]

export const SYMBOLS: Map<string, SymbolDef> = new Map(SYMBOL_GROUPS.flatMap((g) => g.items.map((s) => [s.id, s])))

const plain = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Símbolos cuyo nombre (en español o en inglés), grupo o etiquetas contienen todas las palabras de `query`, sin mirar tildes. */
export function findSymbols(query: string): SymbolGroup[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return SYMBOL_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((s) => {
      const text = plain(`${s.name} ${EN[s.name] ?? ''} ${s.tags ?? ''} ${g.name} ${EN[g.name] ?? ''} ${s.id}`)
      return words.every((w) => text.includes(w))
    })
  })).filter((g) => g.items.length > 0)
}
