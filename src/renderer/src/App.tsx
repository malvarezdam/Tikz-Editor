import Canvas from '@/canvas/Canvas'
import Toolbar from '@/panels/Toolbar'
import Gallery from '@/panels/Gallery'
import QuickBar from '@/panels/QuickBar'
import SidePanel from '@/panels/SidePanel'
import CodePanel from '@/panels/CodePanel'
import ImportDialog from '@/panels/ImportDialog'
import HelpDialog from '@/panels/HelpDialog'
import SettingsDialog from '@/panels/SettingsDialog'
import PngDialog from '@/panels/PngDialog'
import { useUi } from '@/store/ui'
import { useCommands } from '@/io/commands'
import { useDoc } from '@/store/doc'
import { isDirty, UNTITLED, useFile } from '@/store/file'
import { tr } from '../../shared/i18n'

/** Nombre del dibujo, con un punto si hay cambios sin guardar. */
function FileName() {
  const { name, saved, notice } = useFile()
  const dirty = useDoc((s) => isDirty(s.doc, saved))
  return (
    <header className="topbar">
      <QuickBar />
      <span className="file-name">{name ?? UNTITLED}</span>
      {dirty && <span className="unsaved" title={tr('Hay cambios sin guardar')} />}
      <span className="notice">{notice}</span>
    </header>
  )
}

export default function App() {
  useCommands()
  const dialog = useUi((s) => s.dialog)
  const layout = useUi((s) => s.layout)
  return (
    <div className={`app${layout.gallery ? ' with-gallery' : ''}${layout.code ? '' : ' no-code'}`}>
      <FileName />
      <aside className="toolbar">
        <Toolbar />
      </aside>
      {layout.gallery && <Gallery />}
      <main className="canvas-wrap">
        <Canvas />
      </main>
      <SidePanel />
      <CodePanel />
      {dialog === 'import' && <ImportDialog />}
      {dialog === 'png' && <PngDialog />}
      {dialog === 'settings' && <SettingsDialog />}
      {dialog === 'help' && <HelpDialog />}
    </div>
  )
}
