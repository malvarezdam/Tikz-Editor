// Monta la skill en `dist/skill/<idioma>/tikz-editor` (`npm run skill`): instrucciones, guía y el programa tikzfig.mjs.
import { copyFile, cp, mkdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'vite'

const NAMES = { es: 'referencia.md', en: 'reference.md' }

for (const lang of ['es', 'en']) {
  const out = resolve('dist/skill', lang, 'tikz-editor')
  await rm(out, { recursive: true, force: true })
  await mkdir(out, { recursive: true })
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
      rollupOptions: { output: { entryFileNames: 'tikzfig.mjs', codeSplitting: false } }
    }
  })
  await copyFile(join('skill', lang, 'SKILL.md'), join(out, 'SKILL.md'))
  await copyFile('LICENSE', join(out, 'LICENSE'))
  await cp('skill/ejemplos', join(out, 'ejemplos'), { recursive: true })
  await copyFile(join('skill', lang, NAMES[lang]), join(out, NAMES[lang]))
}
