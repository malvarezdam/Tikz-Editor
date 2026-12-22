// Contenido de los archivos de imagen que acompañan a un .tex. LaTeX no lee SVG: se convierten en PDF vectorial.
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BrowserWindow } from 'electron'
import type { Asset } from '../shared/api'
import { tr } from '../shared/i18n'

/** Lado mayor de la página del PDF, en pulgadas. En el documento manda el `width` de \includegraphics. */
const PAGE_IN = 6

async function svgToPdf(svg: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'tikz-'))
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  })
  try {
    await writeFile(join(dir, 'i.svg'), svg)
    // La página va en un archivo: una dirección `data:` no admite más de 2 MB. Como <img>, el SVG no ejecuta nada.
    await writeFile(
      join(dir, 'i.html'),
      '<!doctype html><style>html,body{margin:0}img{display:block;width:100vw;height:100vh}</style><img src="i.svg">'
    )
    await win.loadFile(join(dir, 'i.html'))
    const [w, h]: [number, number] = await win.webContents.executeJavaScript(
      '(() => { const i = document.images[0]; return [i.naturalWidth, i.naturalHeight] })()'
    )
    if (!(w > 0 && h > 0)) throw new Error(tr('No se ha podido convertir una imagen SVG en PDF.'))
    const k = PAGE_IN / Math.max(w, h)
    return await win.webContents.printToPDF({
      printBackground: true,
      pageSize: { width: w * k, height: h * k },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      pageRanges: '1'
    })
  } finally {
    win.destroy()
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

export async function assetBytes(a: Asset): Promise<Buffer> {
  const m = /^data:image\/(png|jpeg|svg\+xml);base64,/.exec(a.data)
  if (!m) throw new Error(tr('La imagen «{0}» está dañada.', a.name))
  const bytes = Buffer.from(a.data.slice(m[0].length), 'base64')
  return m[1] === 'svg+xml' && /\.pdf$/i.test(a.name) ? svgToPdf(bytes) : bytes
}
