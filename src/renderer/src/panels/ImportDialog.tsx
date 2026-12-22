import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { fitView } from '@/canvas/fit'
import type { ImageLookup } from '@/importer/images'
import { importTikz, type ImportResult } from '@/importer/toModel'
import { notice, tryFile } from '@/io/commands'
import { readAll } from '@/io/image'
import { fileKey, type ImageData } from '@/model/images'
import { useDoc } from '@/store/doc'
import { record } from '@/store/history'
import { useUi } from '@/store/ui'
import { domMeasure } from './measure'
import { tr } from '../../../shared/i18n'

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

function convert(code: string, picture: number, taken: string[], images: ImageLookup): ImportResult {
  const { measure, done } = domMeasure()
  try {
    return importTikz(code, { measure, taken, images, picture })
  } finally {
    done()
  }
}

/** Resumen de lo que se va a importar y de lo que no se ha podido convertir. */
function Report({ res }: { res: ImportResult }) {
  const figures = res.elements.length - res.raws.length
  if (res.elements.length === 0) return <p>{tr('No se ha encontrado nada que dibujar en este código.')}</p>
  return (
    <>
      <p>
        <strong>{plural(figures, tr('figura editable'), tr('figuras editables'))}</strong>
        {res.raws.length > 0 &&
          ` y ${plural(res.raws.length, tr('bloque sin convertir'), tr('bloques sin convertir'))}.`}
        {res.raws.length === 0 && '.'}
      </p>
      {res.raws.length > 0 && (
        <>
          <p>
            {tr(
              'Los bloques sin convertir se conservan y se exportan tal cual, pero en el lienzo solo se ve su rótulo:'
            )}
          </p>
          <ul>
            {res.raws.map((r, i) => (
              <li key={i}>
                {tr('Línea')} {r.line}: {r.reason} <code>{r.src.length > 70 ? `${r.src.slice(0, 69)}…` : r.src}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      {res.notes.length > 0 && (
        <p>
          {tr('Ajustes ignorados o aproximados:')} {res.notes.join('; ')}.
        </p>
      )}
    </>
  )
}

/** Ventana para pegar código TikZ y convertirlo en figuras. */
export default function ImportDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  const [code, setCode] = useState('')
  const [picture, setPicture] = useState(0)
  const [replace, setReplace] = useState(false)
  const elements = useDoc((s) => s.doc.elements)
  const taken = useMemo(() => (replace ? [] : elements.flatMap((e) => (e.name ? [e.name] : []))), [elements, replace])
  /** Imágenes elegidas aquí, por su nombre sin carpeta ni extensión. */
  const [chosen, setChosen] = useState<ReadonlyMap<string, ImageData>>(new Map())
  const images = useMemo(() => {
    const known = new Map<string, ImageData>()
    for (const e of elements) if (e.type === 'image' && e.data !== '') known.set(fileKey(e.file), e)
    for (const [k, img] of chosen) known.set(k, img)
    return (file: string): ImageData | null => {
      const img = known.get(fileKey(file))
      return img ? { data: img.data, ratio: img.ratio } : null
    }
  }, [elements, chosen])
  // El análisis va por detrás de lo que se escribe, para no frenar el teclado con códigos largos.
  const late = useDeferredValue(code)
  const res = useMemo(
    () => (late.trim() === '' ? null : convert(late, picture, taken, images)),
    [late, picture, taken, images]
  )

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const close = (): void => useUi.getState().setDialog(null)

  function pickImages(missing: string[]): void {
    void tryFile(tr('No se han podido abrir las imágenes.'), async () => {
      const files = await window.api?.openImages(true)
      if (!files) return
      const ready = await readAll(files)
      const next = new Map(chosen)
      for (const { src, img } of ready) next.set(fileKey(src.name), img)
      // Una sola que falta y una sola elegida: es esa, aunque se llame de otra forma.
      if (missing.length === 1 && ready.length === 1) next.set(fileKey(missing[0]), ready[0].img)
      setChosen(next)
    })
  }

  function insert(): void {
    const r = convert(code, picture, taken, images)
    if (r.elements.length === 0) return
    record(() => {
      const doc = useDoc.getState()
      if (replace) doc.removeElements(doc.doc.elements.map((e) => e.id))
      doc.insertElements(r.elements)
    })
    const ui = useUi.getState()
    ui.setTool('select')
    ui.select(r.elements.map((e) => e.id))
    close()
    fitView()
    notice(tr('Importado: {0}', plural(r.elements.length, 'elemento', 'elementos')))
  }

  return (
    // Las teclas no salen de la ventana: Supr o Ctrl+Z no deben tocar el dibujo de detrás.
    <dialog ref={ref} className="import-dialog" onClose={close} onKeyDown={(e) => e.stopPropagation()}>
      <div className="import-body">
        <h2>{tr('Importar código TikZ')}</h2>
        <textarea
          className="import-code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setPicture(0)
          }}
          placeholder={tr('Pega aquí un tikzpicture, un documento entero u órdenes sueltas (\\draw …;)')}
          aria-label={tr('Código TikZ para importar')}
          spellCheck={false}
          wrap="off"
          autoFocus
        />
        {res && res.pictures > 1 && (
          <label className="field">
            <span>{tr('El código tiene varias figuras')}</span>
            <select value={picture} onChange={(e) => setPicture(Number(e.target.value))}>
              {Array.from({ length: res.pictures }, (_, i) => (
                <option key={i} value={i}>
                  {tr('Figura')} {i + 1} {tr('de')} {res.pictures}
                </option>
              ))}
            </select>
          </label>
        )}
        {res && (
          <div className="import-report" aria-live="polite">
            <Report res={res} />
            {res.missing.length > 0 && (
              <p>
                {tr('El código usa imágenes que no están en el dibujo:')} {res.missing.join(', ')}
                {tr('. Elige los archivos con esos nombres.')}{' '}
                <button type="button" className="text-btn" onClick={() => pickImages(res.missing)}>
                  {tr('Elegir imágenes…')}
                </button>
              </p>
            )}
          </div>
        )}
        <div className="import-foot">
          {elements.length > 0 && (
            <label className="field-check">
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              <span>{tr('Sustituir el dibujo actual')}</span>
            </label>
          )}
          <span style={{ marginLeft: 'auto' }} />
          <button type="button" className="copy-btn" onClick={close}>
            {tr('Cancelar')}
          </button>
          <button type="button" className="primary-btn" disabled={!res || res.elements.length === 0} onClick={insert}>
            {tr('Importar')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
