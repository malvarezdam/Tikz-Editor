// Monta la skill (`npm run skill`) en `dist/skill` y sus paquetes en `dist`:
//   tikz-editor-skill-<idioma>.zip    carpeta tikz-editor/ (Claude, ChatGPT, Codex, Antigravity y Gemini CLI)
//   tikz-editor-gemini-<idioma>.zip   lo mismo con SKILL.md en la raíz, como lo pide la app de Gemini
//   tikz-editor-chat-<idioma>.md      todo en un archivo, para chats sin skills
// Solo lleva extensiones que admite la app de Gemini: nada de .mjs ni archivos sin extensión.
import { execFileSync } from 'node:child_process'
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { zipSync } from 'fflate'
import { build } from 'vite'

const TEXT = {
  es: {
    ref: 'referencia.md',
    sym: 'simbolos.md',
    title: '# Símbolos de TikZ Editor',
    intro:
      'Cada línea: nombre | descripción | ancho x alto en cm | terminales, con el símbolo centrado en (0,0) y sin girar.\n' +
      'La definición va en las opciones de `tikzpicture`, separada de las demás por comas.',
    defs: 'Definiciones',
    chat:
      '# Skill de TikZ Editor en un solo archivo\n\n' +
      'Sigue estas instrucciones al hacer figuras TikZ. Aquí no hay programa: aplica «Sin el programa». Los archivos que se\n' +
      'nombran (`referencia.md`, `simbolos.md`, `ejemplos/`) están más abajo, en este mismo documento.',
    example: 'Ejemplo',
    short: 'Figuras TikZ y pgfplots limpias y comprobadas',
    prompt: 'Usa $tikz-editor para hacer una figura TikZ de '
  },
  en: {
    ref: 'reference.md',
    sym: 'symbols.md',
    title: '# TikZ Editor symbols',
    intro:
      'Each line: id | description | width x height in cm | pins, with the symbol centered at (0,0) and not rotated.\n' +
      'The definition goes in the `tikzpicture` options, separated from the others by commas.',
    defs: 'Definitions',
    chat:
      '# TikZ Editor skill in a single file\n\n' +
      'Follow these instructions when making TikZ figures. There is no program here: apply "Without the program". The files\n' +
      'mentioned (`reference.md`, `symbols.md`, `ejemplos/`) are further down, in this same document.',
    example: 'Example',
    short: 'Clean, checked TikZ and pgfplots figures',
    prompt: 'Use $tikz-editor to make a TikZ figure of '
  }
}

// Node 18 no tiene `crypto` como global.
const CRYPTO = "import { webcrypto } from 'node:crypto'; globalThis.crypto ??= webcrypto;"

const read = async (path) => (await readFile(path, 'utf8')).replaceAll('\r\n', '\n')

for (const [lang, t] of Object.entries(TEXT)) {
  const out = resolve('dist/skill', lang, 'tikz-editor')
  await rm(out, { recursive: true, force: true })
  await mkdir(join(out, 'agents'), { recursive: true })
  await build({
    configFile: false,
    logLevel: 'warn',
    resolve: { alias: { '@': resolve('src/renderer/src') } },
    define: { __LANG__: JSON.stringify(lang) },
    ssr: { noExternal: true },
    build: {
      ssr: 'src/skill/cli.ts',
      outDir: join(out, 'scripts'),
      minify: true,
      target: 'node18',
      rollupOptions: { output: { entryFileNames: 'tikzfig.js', codeSplitting: false, banner: CRYPTO } }
    }
  })
  // El programa es un módulo ES: sin esto, Node 18 no lo leería con extensión .js.
  await writeFile(join(out, 'scripts/package.json'), '{ "type": "module" }\n')

  const run = (...args) =>
    execFileSync(process.execPath, [join(out, 'scripts/tikzfig.js'), ...args], { encoding: 'utf8' })
  const list = run('symbols').trim().replace(/^# /gm, '\n## ')
  const symbols = `${t.title}\n\n${t.intro}\n${list}\n\n## ${t.defs}\n\n\`\`\`latex\n${run('symbols', '--defs').trim()}\n\`\`\`\n`
  const skill = await read(join('skill', lang, 'SKILL.md'))
  const ref = await read(join('skill', lang, t.ref))
  await writeFile(join(out, 'SKILL.md'), skill)
  await writeFile(join(out, t.ref), ref)
  await writeFile(join(out, t.sym), symbols)
  await writeFile(join(out, 'LICENSE.txt'), await read('LICENSE'))
  await cp('skill/ejemplos', join(out, 'ejemplos'), { recursive: true })
  // Ficha para la app de ChatGPT y Codex; las demás la ignoran.
  const yaml = { display_name: 'TikZ Editor', short_description: t.short, default_prompt: t.prompt }
  const lines = Object.entries(yaml).map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`)
  await writeFile(join(out, 'agents/openai.yaml'), `interface:\n${lines.join('\n')}\n`)

  const files = (await readdir(out, { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
  const pack = async (name, prefix) => {
    const zip = {}
    for (const f of files) {
      const path = join(f.parentPath, f.name)
      zip[prefix + relative(out, path).replaceAll('\\', '/')] = new Uint8Array(await readFile(path))
    }
    await writeFile(join('dist', name), zipSync(zip, { level: 9 }))
  }
  await pack(`tikz-editor-skill-${lang}.zip`, 'tikz-editor/')
  await pack(`tikz-editor-gemini-${lang}.zip`, '')

  const examples = []
  for (const f of (await readdir('skill/ejemplos')).sort())
    examples.push(
      `# ${t.example}: ${f.replace('.tex', '')}\n\n\`\`\`latex\n${(await read(join('skill/ejemplos', f))).trim()}\n\`\`\``
    )
  const body = skill.replace(/^---\n[\s\S]*?\n---\n/, '').trim()
  await writeFile(
    join('dist', `tikz-editor-chat-${lang}.md`),
    [t.chat, body, ref.trim(), ...examples, symbols].join('\n\n---\n\n')
  )
}
