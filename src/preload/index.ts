import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Api, Command } from '../shared/api'

const api: Api = {
  open: () => ipcRenderer.invoke('file:open'),
  openRequested: () => ipcRenderer.invoke('file:requested'),
  opened: () => ipcRenderer.invoke('file:opened'),
  reset: () => ipcRenderer.invoke('file:reset'),
  save: (text, as) => ipcRenderer.invoke('file:save', text, as),
  exportFile: (kind, content, assets) => ipcRenderer.invoke('file:export', kind, content, assets ?? []),
  openImages: (multiple) => ipcRenderer.invoke('image:open', multiple),
  saveImage: (image) => ipcRenderer.invoke('image:save', image),
  askUnsaved: (name) => ipcRenderer.invoke('dialog:unsaved', name),
  showError: (message, detail) => ipcRenderer.invoke('dialog:error', message, detail),
  setDirty: (dirty) => ipcRenderer.send('win:dirty', dirty),
  closeNow: () => ipcRenderer.send('win:close'),
  setLang: (lang, stash) => ipcRenderer.invoke('lang:set', lang, stash),
  takeStash: () => ipcRenderer.invoke('lang:stash'),
  editText: (cmd) => ipcRenderer.send('win:edit', cmd),
  onCommand: (fn) => {
    const listener = (_e: IpcRendererEvent, cmd: Command): void => fn(cmd)
    ipcRenderer.on('command', listener)
    return () => ipcRenderer.off('command', listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
