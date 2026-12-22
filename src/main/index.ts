import { join, resolve } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { getLang, setLang } from '../shared/i18n'
import { readLang, writeLang } from './lang'
import { registerIpc, unregisterIpc, type WindowState } from './ipc'
import { buildMenu } from './menu'

/** Ventana abierta: la aplicación solo usa una. */
let current: { win: BrowserWindow; state: WindowState } | null = null

/** Dibujo que viene en la línea de órdenes (doble clic en un .tikzdoc), o null. */
function docArg(argv: string[], cwd = process.cwd()): string | null {
  const arg = argv.slice(1).find((a) => /\.tikzdoc$/i.test(a) && !a.startsWith('--'))
  return arg ? resolve(cwd, arg) : null
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    title: 'TikZ Editor',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Sin corrector: marcaría el código, y descarga diccionarios.
      spellcheck: false
    }
  })
  const state: WindowState = { dirty: false, force: false, request: docArg(process.argv) }
  current = { win, state }
  const load = (): Promise<void> => {
    win.setMenu(buildMenu(win))
    const dev = process.env['ELECTRON_RENDERER_URL']
    if (dev) return win.loadURL(`${dev}?lang=${getLang()}`)
    return win.loadFile(join(__dirname, '../renderer/index.html'), { query: { lang: getLang() } })
  }
  registerIpc(win, state, async (lang) => {
    await writeLang(lang)
    setLang(lang)
    // Después de responder a la ventana que lo ha pedido.
    setImmediate(() => void load())
  })

  // Con cambios sin guardar no se cierra: la ventana pregunta y, si procede, pide cerrar con `closeNow`.
  win.on('close', (e) => {
    if (state.force || !state.dirty || win.webContents.isCrashed()) return
    e.preventDefault()
    win.webContents.send('command', 'close')
  })
  win.on('closed', () => {
    unregisterIpc()
    current = null
  })

  // Soltar un archivo o pulsar un enlace no debe sacar a la ventana de la aplicación.
  win.webContents.on('will-navigate', (e) => {
    if (e.url !== win.webContents.getURL()) e.preventDefault()
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  void load()
}

// Un segundo arranque pasa su dibujo a la ventana que ya está abierta.
if (!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance', (_e, argv, cwd) => {
  if (!current) return
  const { win, state } = current
  if (win.isMinimized()) win.restore()
  win.focus()
  const path = docArg(argv, cwd)
  if (!path) return
  state.request = path
  win.webContents.send('command', 'openRequested')
})

app.whenReady().then(() => {
  if (!app.hasSingleInstanceLock()) return
  setLang(readLang())
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
