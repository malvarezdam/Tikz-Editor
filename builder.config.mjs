// Instalador de Windows (`npm run dist`). El resultado queda en `dist/`.
import { copyFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'

export default {
  appId: 'local.tikz-editor',
  productName: 'TikZ Editor',
  // La aplicación descomprimida (cientos de MB) se prepara fuera del proyecto, para que Google Drive no la sincronice.
  directories: { output: join(tmpdir(), 'tikz-editor-dist'), buildResources: 'resources' },
  // Vite ya incluye las librerías en `out/`.
  files: ['out/**', 'package.json', '!node_modules/**'],
  electronDist: 'node_modules/electron/dist',
  electronLanguages: ['es', 'en-US'],
  npmRebuild: false,
  publish: null,
  win: { target: 'nsis', icon: 'resources/icon.ico' },
  fileAssociations: [
    { ext: 'tikzdoc', name: 'TikZ Editor', description: 'TikZ Editor', icon: 'resources/icon.ico' }
  ],
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    installerLanguages: ['es_ES', 'en_US'],
    artifactName: 'TikZ-Editor-${version}.${ext}'
  },
  afterAllArtifactBuild: async ({ artifactPaths }) => {
    await mkdir('dist', { recursive: true })
    for (const p of artifactPaths.filter((f) => f.endsWith('.exe'))) await copyFile(p, join('dist', basename(p)))
    return []
  }
}
