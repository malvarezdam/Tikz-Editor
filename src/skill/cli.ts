// `tikzfig`: el importador, la biblioteca de símbolos y el exportador de TikZ Editor, para usarlos desde la terminal.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, delimiter, dirname, extname, join, resolve } from 'node:path'
import { emptyDoc } from '@/model/defaults'
import type { Doc } from '@/model/types'
import { importTikz } from '@/importer/toModel'
import { serializeDoc } from '@/io/file'
import { texDocument } from '@/io/texdoc'
import { findSymbols } from '@/symbols/library'
import { exportTikz } from '@/tikz/export'
import { picDef } from '@/tikz/symbols'
import { EN } from '../shared/en'
import { getLang, setLang, tr } from '../shared/i18n'
import { lint } from './lint'

/** Idioma con el que se ha compilado el programa. */
declare const __LANG__: 'es' | 'en'

const HELP = {
  es: `tikzfig: figuras TikZ con el motor de TikZ Editor
  symbols [palabras]        símbolos de la biblioteca: nombre, tamaño y terminales
  symbols --defs [palabras] definiciones \\pic de esos símbolos, para usarlos sin este programa
  build <entrada.tikz>      limpia el código, lo repasa y crea .tikz, .tex, .tikzdoc, .pdf y .png
    -o <base>               ruta de salida sin extensión (por defecto, la de la entrada con «_fig»)
    --scale <n>             multiplica las medidas (no las letras)
    --decimals <0-6>        decimales de las coordenadas (2)
    --dpi <n>               resolución del PNG (200)
    --check                 solo repasa: no escribe nada`,
  en: `tikzfig: TikZ figures with the TikZ Editor engine
  symbols [words]           library symbols: name, size and pins
  symbols --defs [words]    \\pic definitions of those symbols, to use them without this program
  build <input.tikz>        cleans the code, checks it and creates .tikz, .tex, .tikzdoc, .pdf and .png
    -o <base>               output path without extension (default: the input's, plus "_fig")
    --scale <n>             multiplies the lengths (not the fonts)
    --decimals <0-6>        decimals in the coordinates (2)
    --dpi <n>               PNG resolution (200)
    --check                 only checks: writes nothing`
}

const print = (s = ''): void => void process.stdout.write(`${s}\n`)
function fail(msg: string): never {
  process.stderr.write(`${msg}\n`)
  process.exit(1)
}

function symbols(words: string, defs = false): void {
  const num = (v: number): string => String(v).replace(/^(-?)0\./, '$1.')
  const groups = findSymbols(words)
  if (groups.length === 0) return print(tr('No hay ningún símbolo con ese nombre.'))
  for (const g of groups) {
    print(`${defs ? '%' : '#'} ${tr(g.name)}`)
    for (const s of g.items) {
      const pins = Object.entries(s.pins).map(([k, [x, y]]) => `${k}(${num(x)},${num(y)})`)
      if (defs) {
        print(`${picDef(s.id, true)},`)
        continue
      }
      const name = getLang() === 'en' ? (EN[s.name] ?? s.name) : s.name
      print(`${s.id} | ${name} | ${num(s.w)}x${num(s.h)} | ${pins.join(' ')}`)
    }
  }
}

/** Programa de LaTeX: en el PATH o donde lo dejan MiKTeX y TeX Live. */
function tool(name: string): string | null {
  const exe = process.platform === 'win32' ? `${name}.exe` : name
  const dirs = [
    ...(process.env['PATH'] ?? '').split(delimiter),
    join(homedir(), 'AppData/Local/Programs/MiKTeX/miktex/bin/x64'),
    'C:/Program Files/MiKTeX/miktex/bin/x64',
    '/Library/TeX/texbin'
  ]
  return (
    dirs
      .filter(Boolean)
      .map((d) => join(d, exe))
      .find((p) => existsSync(p)) ?? null
  )
}

/** Compila el .tex y deja el PDF y el PNG junto a él. Devuelve lo que ha creado; avisa de lo que no. */
function render(base: string, dpi: number): string[] {
  const latex = tool('pdflatex')
  if (!latex) {
    print(tr('AVISO: no hay pdflatex, así que no se ha compilado ni se ha creado la imagen.'))
    return []
  }
  const dir = mkdtempSync(join(tmpdir(), 'tikzfig-'))
  try {
    const args = [
      '-interaction=nonstopmode',
      '-halt-on-error',
      '-no-shell-escape',
      `-output-directory=${dir}`,
      '-jobname=f'
    ]
    const r = spawnSync(latex, [...args, basename(`${base}.tex`)], {
      cwd: dirname(base),
      encoding: 'utf8',
      timeout: 120000
    })
    if (r.status !== 0 || !existsSync(join(dir, 'f.pdf'))) {
      const log = (r.stdout ?? '').split(/\r?\n/)
      const i = log.findIndex((l) => l.startsWith('!'))
      print(tr('ERROR: LaTeX no compila la figura:'))
      print((i < 0 ? log.slice(-12) : log.slice(i, i + 8)).join('\n'))
      process.exitCode = 1
      return []
    }
    writeFileSync(`${base}.pdf`, readFileSync(join(dir, 'f.pdf')))
    const png = tool('pdftoppm')
    if (!png) return ['.pdf']
    const p = spawnSync(png, ['-r', String(dpi), '-png', '-singlefile', join(dir, 'f.pdf'), join(dir, 'f')], {
      timeout: 60000
    })
    if (p.status !== 0) return ['.pdf']
    writeFileSync(`${base}.png`, readFileSync(join(dir, 'f.png')))
    return ['.pdf', '.png']
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function build(args: string[]): void {
  const opt = new Map<string, string>()
  let input: string | null = null
  let check = false
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') check = true
    else if (['-o', '--scale', '--decimals', '--dpi'].includes(args[i])) opt.set(args[i], args[++i] ?? '')
    else if (args[i].startsWith('-') || input !== null) fail(HELP[getLang()])
    else input = args[i]
  }
  if (input === null) fail(HELP[getLang()])
  if (!existsSync(input)) fail(tr('No existe el archivo {0}.', input))
  const number = (key: string, def: number, min: number, max: number): number => {
    const v = opt.has(key) ? Number(opt.get(key)) : def
    if (!(v >= min && v <= max)) fail(tr('{0} debe estar entre {1} y {2}.', key, min, max))
    return v
  }
  const scale = number('--scale', 1, 0.01, 100)
  const decimals = Math.round(number('--decimals', 2, 0, 6))
  const dpi = Math.round(number('--dpi', 200, 30, 1200))

  const r = importTikz(readFileSync(input, 'utf8'))
  if (r.elements.length === 0) fail(tr('No se ha encontrado nada que dibujar en este código.'))
  const base = emptyDoc()
  const doc: Doc = { ...base, elements: r.elements, settings: { ...base.settings, scale, decimals } }
  const list = (title: string, items: string[]): void => {
    if (items.length > 0) print([title, ...items.map((s) => `  - ${s}`)].join('\n'))
  }
  print(tr('{0} figuras editables, {1} bloques sin convertir.', r.elements.length - r.raws.length, r.raws.length))
  list(
    tr('SIN CONVERTIR (se conservan, pero la app no los puede editar ni se repasan):'),
    r.raws.map((x) => tr('línea {0}: {1}', x.line, x.reason))
  )
  list(tr('APROXIMADO:'), r.notes)
  list(tr('FALTAN IMÁGENES:'), r.missing)
  if (r.pictures > 1) print(tr('AVISO: hay {0} figuras en el archivo y solo se usa la primera.', r.pictures))
  const found = lint(r.elements)
  if (found.length === 0) print(tr('Repaso: sin problemas.'))
  list(tr('REVISAR:'), found)
  if (check) return

  const target = resolve(opt.get('-o') || join(dirname(input), `${basename(input, extname(input))}_fig`))
  writeFileSync(`${target}.tikz`, exportTikz(doc))
  writeFileSync(`${target}.tex`, texDocument(doc))
  writeFileSync(`${target}.tikzdoc`, serializeDoc(doc))
  const made = ['.tikz', '.tex', '.tikzdoc', ...render(target, dpi)]
  print(tr('Creado: {0}', made.map((e) => target + e).join('\n        ')))
}

setLang(__LANG__)
const [cmd, ...rest] = process.argv.slice(2)
try {
  if (cmd === 'symbols') symbols(rest.filter((w) => w !== '--defs').join(' '), rest.includes('--defs'))
  else if (cmd === 'build') build(rest)
  else print(HELP[getLang()])
} catch (e) {
  fail(e instanceof Error ? e.message : String(e))
}
