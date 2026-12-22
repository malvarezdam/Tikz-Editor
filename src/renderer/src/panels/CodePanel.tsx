import { useEffect, useMemo, useRef, useState } from 'react'
import { useDoc } from '@/store/doc'
import { useUi } from '@/store/ui'
import { exportTikz } from '@/tikz/export'
import { tr } from '../../../shared/i18n'

/** Tiempo que el botón muestra "Copiado", en ms. */
const COPIED_MS = 1500

/** Código TikZ del documento en vivo, con botón Copiar. */
export default function CodePanel() {
  const doc = useDoc((s) => s.doc)
  const code = useMemo(() => exportTikz(doc), [doc])
  const [copied, setCopied] = useState(false)
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), COPIED_MS)
    return () => window.clearTimeout(t)
  }, [copied])

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      // Respaldo si el portapapeles moderno está bloqueado: seleccionar el código y copiarlo a la antigua.
      const t = areaRef.current
      if (!t) return
      t.focus()
      t.select()
      if (!document.execCommand('copy')) return
    }
    setCopied(true)
  }

  const open = useUi((s) => s.layout.code)
  return (
    <section className="codepanel">
      <div className="codepanel-head">
        <button
          type="button"
          className="fold-btn panel-title"
          aria-expanded={open}
          title={open ? tr('Ocultar el código') : tr('Ver el código')}
          onClick={() => useUi.getState().toggle('code')}
        >
          {open ? '▾' : '▸'} {tr('Código TikZ')}
        </button>
        <button type="button" className="copy-btn import-btn" onClick={() => useUi.getState().setDialog('import')}>
          {tr('Importar…')}
        </button>
        <button type="button" className="copy-btn" onClick={() => void copy()}>
          {copied ? tr('Copiado') : tr('Copiar')}
        </button>
      </div>
      {/* textarea de solo lectura: así Ctrl+A / Ctrl+C actúan sobre el código y no sobre las figuras (keys.ts ignora campos de texto) */}
      <textarea
        ref={areaRef}
        className="code-view"
        value={code}
        readOnly
        spellCheck={false}
        wrap="off"
        aria-label={tr('Código TikZ')}
      />
    </section>
  )
}
