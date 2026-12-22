import { app, Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { Command } from '../shared/api'
import { getLang, tr, type Lang } from '../shared/i18n'

/** Menú de la ventana. Cada opción manda su orden a la ventana, que es quien sabe qué hay dibujado y seleccionado. */
export function buildMenu(win: BrowserWindow): Menu {
  const item = (label: string, cmd: Command, accelerator?: string): MenuItemConstructorOptions => ({
    label,
    accelerator,
    click: () => win.webContents.send('command', cmd)
  })
  /** El atajo solo se muestra: la tecla la atiende la propia ventana (keys.ts o el campo de texto). */
  const shown = (label: string, cmd: Command, accelerator: string): MenuItemConstructorOptions => ({
    ...item(label, cmd, accelerator),
    registerAccelerator: false
  })
  const lang = (label: string, l: Lang): MenuItemConstructorOptions => ({
    ...item(label, `lang:${l}`),
    type: 'radio',
    checked: getLang() === l
  })
  const sep: MenuItemConstructorOptions = { type: 'separator' }

  const template: MenuItemConstructorOptions[] = [
    {
      label: tr('&Archivo'),
      submenu: [
        item(tr('Nuevo'), 'new', 'CmdOrCtrl+N'),
        item(tr('Abrir…'), 'open', 'CmdOrCtrl+O'),
        sep,
        item(tr('Guardar'), 'save', 'CmdOrCtrl+S'),
        item(tr('Guardar como…'), 'saveAs', 'CmdOrCtrl+Shift+S'),
        sep,
        item(tr('Importar código TikZ…'), 'import', 'CmdOrCtrl+I'),
        item(tr('Exportar a LaTeX (.tex)…'), 'exportTex', 'CmdOrCtrl+E'),
        item(tr('Exportar a SVG…'), 'exportSvg', 'CmdOrCtrl+Shift+E'),
        item(tr('Exportar como PNG…'), 'exportPng'),
        sep,
        item(tr('Preferencias…'), 'settings', 'CmdOrCtrl+,'),
        sep,
        { label: tr('Salir'), click: () => win.close() }
      ]
    },
    {
      label: tr('&Edición'),
      submenu: [
        shown(tr('Deshacer'), 'undo', 'CmdOrCtrl+Z'),
        shown(tr('Rehacer'), 'redo', 'CmdOrCtrl+Y'),
        sep,
        shown(tr('Cortar'), 'cut', 'CmdOrCtrl+X'),
        shown(tr('Copiar'), 'copy', 'CmdOrCtrl+C'),
        shown(tr('Pegar'), 'paste', 'CmdOrCtrl+V'),
        shown(tr('Duplicar'), 'duplicate', 'CmdOrCtrl+D'),
        shown(tr('Girar 90°'), 'rotate', 'CmdOrCtrl+R'),
        shown(tr('Borrar'), 'delete', 'Delete'),
        sep,
        shown(tr('Insertar imagen…'), 'insertImage', 'I'),
        sep,
        shown(tr('Seleccionar todo'), 'selectAll', 'CmdOrCtrl+A'),
        sep,
        shown(tr('Agrupar'), 'group', 'CmdOrCtrl+G'),
        shown(tr('Desagrupar'), 'ungroup', 'CmdOrCtrl+Shift+G')
      ]
    },
    {
      label: tr('&Ver'),
      submenu: [
        item(tr('Acercar'), 'zoomIn', 'CmdOrCtrl+Plus'),
        item(tr('Alejar'), 'zoomOut', 'CmdOrCtrl+-'),
        item(tr('Ver todo el dibujo'), 'fit', 'CmdOrCtrl+0'),
        sep,
        shown(tr('Galería de símbolos'), 'symbols', 'S'),
        sep,
        // Siempre con los dos nombres, para encontrarlo desde cualquier idioma.
        { label: 'Idioma / Language', submenu: [lang('Español', 'es'), lang('English', 'en')] },
        { label: tr('Pantalla completa'), role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [sep, { role: 'toggleDevTools' } as MenuItemConstructorOptions])
      ]
    },
    {
      label: tr('A&yuda'),
      submenu: [item(tr('Atajos de teclado'), 'help', 'F1')]
    }
  ]
  return Menu.buildFromTemplate(template)
}
