import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import type { Element, Id, Point, SymbolElement } from '@/model/types'
import {
  boxFromPoints,
  elementBox,
  elementsInBox,
  hitTopmost,
  isConnectable,
  isRotatable,
  nodeShape,
  rotationPivot,
  type Box
} from '@/model/geom'
import { setGeom } from '@/model/props'
import { useDoc } from '@/store/doc'
import { useUi } from '@/store/ui'
import { record, useHistory } from '@/store/history'
import { makeConnector, makeCurve, makeDot, makeFunc, makeLine, makeSymbol, makeText } from '@/model/defaults'
import Grid from './Grid'
import ElementView from './ElementView'
import SelectionLayer from './SelectionLayer'
import Handles from './Handles'
import Pins from './Pins'
import { SYMBOLS } from '@/symbols/library'
import { nearestPin, pinPoint } from '@/symbols/symbol'
import { ARC_SNAP_DEG, arcFromDrag, boxFromDrag, createFromDrag, isClick, isCreateTool } from './tools/create'
import { applyBox, isHandle, resizeBox, resizeKeep, scaleFunc, keepsRatio, type Handle } from './tools/resize'
import { boxSelection, clickGroupSelection, HIT_TOL_PX } from './tools/select'
import { lineClick, lineFinish } from './tools/line'
import { dragView } from '@/model/axis3d'
import { setVertex } from '@/model/pathgeom'
import { arcPoints, setArcVertex } from '@/model/miscgeom'
import { expandGroups, groupMembers } from '@/model/groups'
import { cmToPx, PX_PER_CM, snappedDelta, snapPoint, toModel, toScreen } from './viewport'
import { useCanvasKeys } from './keys'
import { imageFilesOf, insertImages } from '@/io/image'
import { tr } from '../../../shared/i18n'

/** Lleva el foco al campo principal del panel (la expresión de una función o el Texto) y selecciona su contenido. */
function focusMainField(): void {
  requestAnimationFrame(() => {
    const t = (document.getElementById('func-expr') ?? document.getElementById('prop-text')) as
      HTMLInputElement | HTMLTextAreaElement | null
    t?.focus()
    t?.select()
  })
}

/** Tipo de dato al arrastrar un símbolo desde la galería. */
export const SYMBOL_MIME = 'text/x-tikz-symbol'

export default function Canvas() {
  useCanvasKeys()
  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [draft, setDraft] = useState<{ a: Point; b: Point } | null>(null)
  const [marquee, setMarquee] = useState<{ a: Point; b: Point; shift: boolean } | null>(null)
  /**
   * Línea en construcción: puntos ya puestos y posición del ratón.
   * `fresh` = la creó el gesto en curso (pulsar sin soltar aún): si se suelta lejos, es un arrastre.
   */
  const [lineDraft, setLineDraft] = useState<{ points: Point[]; cursor: Point; fresh: boolean } | null>(null)
  /** Curva en construcción: arrastre de `a` a `b`. */
  const [curveDraft, setCurveDraft] = useState<{ a: Point; b: Point } | null>(null)
  /** Conector en construcción: elemento de origen y posición del ratón. */
  const [connectDraft, setConnectDraft] = useState<{ from: Id; pin?: string; cursor: Point } | null>(null)
  /** Arco en construcción: centro `a` (pegado a la rejilla) y posición del ratón `b` (sin pegar). */
  const [arcDraft, setArcDraft] = useState<{ a: Point; b: Point } | null>(null)
  /** Dónde caería el símbolo elegido. */
  const [ghost, setGhost] = useState<Point | null>(null)
  const centered = useRef(false)
  const panStart = useRef<{ x: number; y: number } | null>(null)
  /**
   * Arrastre de movimiento en curso. `applied` = desplazamiento ya aplicado al documento.
   * `hitIds` = el elemento pulsado y, si tiene grupo, los demás miembros.
   */
  /** `before` (aquí y en resizeRef) = elementos al empezar el gesto: al soltar se registra un solo paso de deshacer. */
  const moveRef = useRef<{
    start: Point
    applied: Point
    moved: boolean
    hitIds: Id[]
    shift: boolean
    before: Element[]
  } | null>(null)
  const resizeRef = useRef<{ id: Id; handle: Handle; startBox: Box; before: Element[] } | null>(null)
  /** Arrastre de un vértice de línea o curva (índice según `vertices()` de pathgeom) o de un extremo de arco. */
  const vertexRef = useRef<{ id: Id; index: number; before: Element[] } | null>(null)
  /** Giro con el tirador de giro (`data-rotate`) del elemento seleccionado. */
  const rotateRef = useRef<{ id: Id; before: Element[] } | null>(null)
  /** Giro de la vista de unos ejes 3D, con su tirador (`data-view`) o arrastrándolos con Alt. */
  const viewRef = useRef<{ id: Id; start: Point; before: Element[] } | null>(null)
  const elements = useDoc((s) => s.doc.elements)
  const gridStep = useDoc((s) => s.doc.settings.gridStep)
  const showGrid = useDoc((s) => s.doc.settings.showGrid)
  const snap = useDoc((s) => s.doc.settings.snap)
  const viewport = useUi((s) => s.viewport)
  const tool = useUi((s) => s.tool)
  const symbol = useUi((s) => s.symbol)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const ro = new ResizeObserver(() => {
      const { width, height } = svg.getBoundingClientRect()
      setSize({ width, height })
      if (width > 0 && !centered.current) {
        centered.current = true
        useUi.getState().setViewport({ panX: width / 2, panY: height / 2 })
      }
    })
    ro.observe(svg)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const r = svg.getBoundingClientRect()
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
      useUi.getState().zoomAt(e.clientX - r.left, e.clientY - r.top, factor)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  // Cambiar de herramienta (Esc vuelve a Seleccionar) descarta la línea a medias.
  useEffect(() => {
    if (tool !== 'line') setLineDraft(null)
  }, [tool])

  // Enter termina la línea en construcción.
  useEffect(() => {
    if (!lineDraft) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') finishLine(lineDraft.points, false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lineDraft])

  /** Crea la línea (abierta: necesita ≥ 2 puntos), la selecciona y vuelve a Seleccionar. Sin puntos suficientes: la descarta. */
  function finishLine(points: Point[], closed: boolean): void {
    setLineDraft(null)
    const pts = closed ? points : lineFinish(points)
    if (!pts) return
    const el = makeLine(pts, closed)
    record(() => useDoc.getState().addElement(el))
    useUi.getState().select([el.id])
    useUi.getState().setTool('select')
  }

  function rawPoint(e: { clientX: number; clientY: number }): Point {
    const r = svgRef.current!.getBoundingClientRect()
    return toModel({ x: e.clientX - r.left, y: e.clientY - r.top }, viewport)
  }

  function modelPoint(e: PointerEvent<SVGSVGElement>): Point {
    return snapPoint(rawPoint(e), gridStep, snap)
  }

  /** Terminal de símbolo a menos de 10 px de `p`, o null. */
  function pinNear(p: Point): { id: Id; pin: string; at: Point } | null {
    let best: { id: Id; pin: string; at: Point; dist: number } | null = null
    for (const el of elements) {
      if (el.type !== 'symbol' || el.hidden) continue
      const n = nearestPin(el, p)
      if (n.dist < (best?.dist ?? 10 / (PX_PER_CM * viewport.zoom))) best = { id: el.id, ...n }
    }
    return best
  }

  /** Punto de una línea: un terminal cercano o, si no, la rejilla. */
  function linePoint(e: PointerEvent<SVGSVGElement>): Point {
    return pinNear(rawPoint(e))?.at ?? modelPoint(e)
  }

  /** Extremo de un conector: un terminal cercano o la figura que haya debajo. */
  function linkEnd(p: Point): { id: Id; pin?: string } | null {
    const near = pinNear(p)
    if (near) return { id: near.id, pin: near.pin }
    const el = connectableAt(p)
    return el && { id: el.id, pin: el.type === 'symbol' ? nearestPin(el, p).pin : undefined }
  }

  function placeSymbol(id: string, at: Point, keep: boolean): void {
    const el = makeSymbol(snapPoint(at, gridStep, snap), id)
    record(() => useDoc.getState().addElement(el))
    useUi.getState().select([el.id])
    if (!keep) useUi.getState().setTool('select')
  }

  /** Elemento conectable (rect, elipse, imagen o texto) más alto bajo el punto, o null. */
  function connectableAt(p: Point): Element | null {
    return hitTopmost(elements.filter(isConnectable), p, HIT_TOL_PX / (PX_PER_CM * viewport.zoom))
  }

  /** Ejes 3D cuya vista gira este gesto, o null. */
  function viewTarget(e: PointerEvent<SVGSVGElement>): Id | null {
    if ((e.target as SVGElement).dataset.view !== undefined) return useUi.getState().selection[0] ?? null
    if (!e.altKey) return null
    const hit = hitTopmost(elements, rawPoint(e), HIT_TOL_PX / (PX_PER_CM * viewport.zoom))
    return hit?.type === 'axis3d' ? hit.id : null
  }

  function handlePointerDown(e: PointerEvent<SVGSVGElement>): void {
    if (e.button === 1) {
      e.preventDefault()
      panStart.current = { x: e.clientX, y: e.clientY }
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && isCreateTool(tool)) {
      const p = modelPoint(e)
      setDraft({ a: p, b: p })
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'line') {
      // El primer punto se pone al pulsar; los siguientes, al soltar (ver handlePointerUp).
      const p = linePoint(e)
      if (!lineDraft) setLineDraft({ points: [p], cursor: p, fresh: true })
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'curve') {
      const p = modelPoint(e)
      setCurveDraft({ a: p, b: p })
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'arc') {
      const p = modelPoint(e)
      setArcDraft({ a: p, b: p })
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'connector') {
      // Se empieza pulsando sobre una figura; pulsar en vacío no hace nada.
      const p = rawPoint(e)
      const src = linkEnd(p)
      if (src) {
        setConnectDraft({ from: src.id, pin: src.pin, cursor: p })
        svgRef.current!.setPointerCapture(e.pointerId)
      }
    } else if (e.button === 0 && tool === 'select' && viewTarget(e)) {
      const id = viewTarget(e)!
      useUi.getState().select([id])
      viewRef.current = { id, start: { x: e.clientX, y: e.clientY }, before: useDoc.getState().doc.elements }
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'select' && (e.target as SVGElement).dataset.rotate !== undefined) {
      rotateRef.current = { id: useUi.getState().selection[0], before: useDoc.getState().doc.elements }
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'select' && (e.target as SVGElement).dataset.vertex !== undefined) {
      vertexRef.current = {
        id: useUi.getState().selection[0],
        index: Number((e.target as SVGElement).dataset.vertex),
        before: useDoc.getState().doc.elements
      }
      svgRef.current!.setPointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'select' && isHandle((e.target as SVGElement).dataset.handle)) {
      const handle = (e.target as SVGElement).dataset.handle as Handle
      const id = useUi.getState().selection[0]
      const el = elements.find((x) => x.id === id)
      if (el) {
        resizeRef.current = { id, handle, startBox: elementBox(el), before: useDoc.getState().doc.elements }
        svgRef.current!.setPointerCapture(e.pointerId)
      }
    } else if (e.button === 0 && tool === 'select') {
      const p = rawPoint(e)
      const hit = hitTopmost(elements, p, HIT_TOL_PX / (PX_PER_CM * viewport.zoom))
      const ui = useUi.getState()
      const hitIds = hit ? groupMembers(elements, hit.id) : []
      const next = clickGroupSelection(ui.selection, hitIds, e.shiftKey)
      ui.select(next)
      if (!hit) {
        setMarquee({ a: p, b: p, shift: e.shiftKey })
        svgRef.current!.setPointerCapture(e.pointerId)
      } else if (next.includes(hit.id)) {
        moveRef.current = {
          start: p,
          applied: { x: 0, y: 0 },
          moved: false,
          hitIds,
          shift: e.shiftKey,
          before: useDoc.getState().doc.elements
        }
        svgRef.current!.setPointerCapture(e.pointerId)
      }
    }
  }

  function handlePointerMove(e: PointerEvent<SVGSVGElement>): void {
    if (panStart.current) {
      useUi.getState().panBy(e.clientX - panStart.current.x, e.clientY - panStart.current.y)
      panStart.current = { x: e.clientX, y: e.clientY }
    }
    if (draft) {
      setDraft({ a: draft.a, b: modelPoint(e) })
    }
    if (marquee) {
      setMarquee({ ...marquee, b: rawPoint(e) })
    }
    if (lineDraft) {
      setLineDraft({ ...lineDraft, cursor: linePoint(e) })
    }
    if (curveDraft) {
      setCurveDraft({ a: curveDraft.a, b: modelPoint(e) })
    }
    if (connectDraft) {
      setConnectDraft({ ...connectDraft, cursor: pinNear(rawPoint(e))?.at ?? rawPoint(e) })
    }
    if (arcDraft) {
      setArcDraft({ a: arcDraft.a, b: rawPoint(e) })
    }
    if (tool === 'symbol') setGhost(modelPoint(e))
    const m = moveRef.current
    if (m) {
      const d = snappedDelta(m.start, rawPoint(e), gridStep, snap)
      const ddx = d.x - m.applied.x
      const ddy = d.y - m.applied.y
      if (ddx !== 0 || ddy !== 0) {
        useDoc.getState().moveElements(useUi.getState().selection, ddx, ddy)
        m.applied = d
        m.moved = true
      }
    }
    const rz = resizeRef.current
    if (rz) {
      const p = modelPoint(e)
      const start = rz.before.find((x) => x.id === rz.id)
      const keep = start !== undefined && keepsRatio(start, rz.handle)
      const box = (keep ? resizeKeep : resizeBox)(rz.startBox, rz.handle, p)
      useDoc.getState().updateElement(rz.id, (el) => {
        if (start?.type === 'func') scaleFunc(el, start, rz.startBox, rz.handle, p)
        else applyBox(el, box)
      })
    }
    const rt = rotateRef.current
    if (rt) {
      // Ángulo del ratón visto desde el pivote; el tirador está "arriba" (90°). Con imán, múltiplos de 15°.
      const el = useDoc.getState().doc.elements.find((x) => x.id === rt.id)
      if (el && isRotatable(el)) {
        const pv = rotationPivot(el)
        const q = rawPoint(e)
        const step = snap ? ARC_SNAP_DEG : 1
        const deg = Math.round(((Math.atan2(q.y - pv.y, q.x - pv.x) * 180) / Math.PI - 90) / step) * step
        useDoc.getState().updateElement(rt.id, (d) => setGeom(d, 'rotate', deg))
      }
    }
    const vw = viewRef.current
    if (vw) {
      const from = vw.before.find((x) => x.id === vw.id)
      if (from?.type === 'axis3d') {
        const next = dragView(from, e.clientX - vw.start.x, e.clientY - vw.start.y, snap ? 5 : 1)
        useDoc.getState().updateElement(vw.id, (d) => void (d.type === 'axis3d' && Object.assign(d, next)))
      }
    }
    const vx = vertexRef.current
    if (vx) {
      const p = linePoint(e)
      const raw = rawPoint(e)
      useDoc.getState().updateElement(vx.id, (el) => {
        if (el.type === 'line' || el.type === 'curve') setVertex(el, vx.index, p)
        else if (el.type === 'arc') setArcVertex(el, vx.index, raw, snap ? ARC_SNAP_DEG : 1)
      })
    }
  }

  function handlePointerUp(e: PointerEvent<SVGSVGElement>): void {
    if (e.button === 1 && panStart.current) {
      panStart.current = null
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && draft && isCreateTool(tool)) {
      const el = createFromDrag(tool, draft.a, modelPoint(e))
      const before = useDoc.getState().doc.elements
      useDoc.getState().addElement(el)
      useHistory.getState().commit(before)
      useUi.getState().select([el.id])
      useUi.getState().setTool('select')
      if (tool === 'axis' || tool === 'axis3d') focusMainField()
      setDraft(null)
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && marquee) {
      // Un elemento de un grupo dentro del recuadro selecciona el grupo entero.
      const inBox = expandGroups(
        elements,
        elementsInBox(elements, boxFromPoints(marquee.a, rawPoint(e))).map((el) => el.id)
      )
      const ui = useUi.getState()
      ui.select(boxSelection(ui.selection, inBox, marquee.shift))
      setMarquee(null)
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && moveRef.current) {
      const m = moveRef.current
      if (!m.moved && !m.shift) useUi.getState().select(m.hitIds)
      useHistory.getState().commit(m.before)
      moveRef.current = null
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && resizeRef.current) {
      useHistory.getState().commit(resizeRef.current.before)
      resizeRef.current = null
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && rotateRef.current) {
      useHistory.getState().commit(rotateRef.current.before)
      rotateRef.current = null
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && viewRef.current) {
      useHistory.getState().commit(viewRef.current.before)
      viewRef.current = null
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && vertexRef.current) {
      useHistory.getState().commit(vertexRef.current.before)
      vertexRef.current = null
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'line' && lineDraft) {
      svgRef.current!.releasePointerCapture(e.pointerId)
      const up = linePoint(e)
      const pts = lineDraft.points
      if (lineDraft.fresh && !isClick(pts[0], up)) {
        // Arrastrar desde el primer punto dibuja un segmento de una vez.
        finishLine([pts[0], up], false)
      } else {
        const step = lineClick(pts, up, (2 * HIT_TOL_PX) / (PX_PER_CM * viewport.zoom))
        if (step.kind === 'finish') finishLine(step.points, step.closed)
        else setLineDraft({ points: step.points, cursor: up, fresh: false })
      }
    } else if (e.button === 0 && curveDraft) {
      // Un clic sin arrastrar crea una curva de 3 cm hacia la derecha.
      const up = modelPoint(e)
      const a = curveDraft.a
      const el = makeCurve(a, isClick(a, up) ? { x: a.x + 3, y: a.y } : up)
      record(() => useDoc.getState().addElement(el))
      useUi.getState().select([el.id])
      useUi.getState().setTool('select')
      setCurveDraft(null)
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && connectDraft) {
      // Soltar sobre otra figura crea el conector; en vacío o sobre la misma, se descarta.
      const dst = linkEnd(rawPoint(e))
      if (dst && dst.id !== connectDraft.from) {
        const src = elements.find((e): e is SymbolElement => e.id === connectDraft.from && e.type === 'symbol')
        const el = makeConnector(connectDraft.from, dst.id)
        if (connectDraft.pin) el.fromPin = connectDraft.pin
        if (dst.pin) el.toPin = dst.pin
        if (connectDraft.pin && dst.pin) {
          // Entre dos símbolos es un cable: sin punta y en ángulo recto.
          el.style.arrowEnd = 'none'
          // Sale en la dirección del terminal: en vertical si está arriba o abajo del símbolo.
          const [s, a] = [src, src && pinPoint(src, connectDraft.pin)]
          el.route = s && a && Math.abs(a.y - s.center.y) > Math.abs(a.x - s.center.x) ? 'vh' : 'hv'
        }
        record(() => useDoc.getState().addElement(el))
        useUi.getState().select([el.id])
        useUi.getState().setTool('select')
      }
      setConnectDraft(null)
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && arcDraft) {
      const el = arcFromDrag(arcDraft.a, rawPoint(e), gridStep, snap)
      record(() => useDoc.getState().addElement(el))
      useUi.getState().select([el.id])
      useUi.getState().setTool('select')
      setArcDraft(null)
      svgRef.current!.releasePointerCapture(e.pointerId)
    } else if (e.button === 0 && tool === 'symbol') {
      placeSymbol(useUi.getState().symbol, rawPoint(e), e.shiftKey)
    } else if (e.button === 0 && tool === 'dot') {
      const el = makeDot(modelPoint(e))
      record(() => useDoc.getState().addElement(el))
      useUi.getState().select([el.id])
      useUi.getState().setTool('select')
    } else if (e.button === 0 && tool === 'text') {
      // Al soltar (no al pulsar): el mousedown del navegador ya movió el foco y no lo quita del campo Texto.
      const el = makeText(modelPoint(e), tr('Texto'))
      record(() => useDoc.getState().addElement(el))
      useUi.getState().select([el.id])
      useUi.getState().setTool('select')
      focusMainField()
    } else if (e.button === 0 && tool === 'func') {
      // El clic marca el (0,0) de la función.
      const el = makeFunc(modelPoint(e))
      record(() => useDoc.getState().addElement(el))
      useUi.getState().select([el.id])
      useUi.getState().setTool('select')
      focusMainField()
    }
  }

  /** Doble clic sobre un elemento: lo selecciona solo a él y lleva el foco a su campo Texto (o a su expresión). */
  function handleDoubleClick(e: MouseEvent<SVGSVGElement>): void {
    // Con la herramienta línea, el doble clic termina la línea (el segundo clic no añadió punto).
    if (tool === 'line') {
      if (lineDraft) finishLine(lineDraft.points, false)
      return
    }
    if (tool !== 'select') return
    const hit = hitTopmost(elements, rawPoint(e), HIT_TOL_PX / (PX_PER_CM * viewport.zoom))
    if (!hit) return
    useUi.getState().select([hit.id])
    focusMainField()
  }

  return (
    <svg
      ref={svgRef}
      className="canvas"
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        background: '#ffffff',
        touchAction: 'none',
        // Arrastrar no selecciona los textos del dibujo.
        userSelect: 'none',
        cursor:
          isCreateTool(tool) ||
          tool === 'line' ||
          tool === 'curve' ||
          tool === 'connector' ||
          tool === 'arc' ||
          tool === 'dot' ||
          tool === 'symbol' ||
          tool === 'func'
            ? 'crosshair'
            : tool === 'text'
              ? 'text'
              : 'default'
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onPointerLeave={() => setGhost(null)}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(SYMBOL_MIME)) e.preventDefault()
      }}
      onDrop={(e) => {
        e.preventDefault()
        const at = rawPoint(e)
        const symbol = e.dataTransfer.getData(SYMBOL_MIME)
        if (SYMBOLS.has(symbol)) {
          placeSymbol(symbol, at, false)
          return
        }
        void imageFilesOf(e.dataTransfer).then((files) => insertImages(files, at))
      }}
      onMouseDown={(e) => {
        if (e.button === 1) e.preventDefault()
      }}
    >
      <Grid viewport={viewport} width={size.width} height={size.height} step={showGrid ? gridStep : null} />
      {elements.map((el) => (
        <ElementView key={el.id} el={el} viewport={viewport} />
      ))}
      <SelectionLayer />
      <Handles />
      {(tool === 'line' || tool === 'connector') && <Pins viewport={viewport} />}
      {tool === 'symbol' && ghost && (
        <g pointerEvents="none" opacity={0.5}>
          <ElementView el={makeSymbol(ghost, symbol)} viewport={viewport} />
        </g>
      )}
      {marquee &&
        (() => {
          const a = toScreen(marquee.a, viewport)
          const b = toScreen(marquee.b, viewport)
          return (
            <rect
              pointerEvents="none"
              x={Math.min(a.x, b.x)}
              y={Math.min(a.y, b.y)}
              width={Math.abs(b.x - a.x)}
              height={Math.abs(b.y - a.y)}
              fill="rgba(9,105,218,0.08)"
              stroke="#0969da"
              strokeWidth={1}
            />
          )
        })()}
      {draft &&
        isCreateTool(tool) &&
        !isClick(draft.a, draft.b) &&
        (() => {
          const box = boxFromDrag(draft.a, draft.b)
          const c = toScreen(box.center, viewport)
          const w = cmToPx(box.w, viewport.zoom)
          const h = cmToPx(box.h, viewport.zoom)
          return (
            <g pointerEvents="none" stroke="#0969da" strokeDasharray="4 3" fill="rgba(9,105,218,0.06)">
              {tool === 'ellipse' ? (
                <ellipse cx={c.x} cy={c.y} rx={w / 2} ry={h / 2} />
              ) : (
                <rect x={c.x - w / 2} y={c.y - h / 2} width={w} height={h} />
              )}
            </g>
          )
        })()}
      {lineDraft && (
        <g pointerEvents="none" fill="none" stroke="#0969da" strokeWidth={1}>
          <polyline
            strokeDasharray="4 3"
            points={[...lineDraft.points, lineDraft.cursor]
              .map((p) => {
                const s = toScreen(p, viewport)
                return `${s.x},${s.y}`
              })
              .join(' ')}
          />
          {lineDraft.points.length >= 3 &&
            (() => {
              // Aro sobre el primer punto: clic ahí cierra el polígono.
              const s = toScreen(lineDraft.points[0], viewport)
              return <circle cx={s.x} cy={s.y} r={6} />
            })()}
        </g>
      )}
      {connectDraft &&
        (() => {
          const src = elements.find((x) => x.id === connectDraft.from)
          const shape = src ? nodeShape(src, connectDraft.pin) : null
          if (!shape) return null
          const a = toScreen(shape.center, viewport)
          const b = toScreen(connectDraft.cursor, viewport)
          return (
            <line
              pointerEvents="none"
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="#0969da"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          )
        })()}
      {arcDraft &&
        !isClick(arcDraft.a, arcDraft.b) &&
        (() => {
          // Vista previa: el arco que se creará y su radio inicial.
          const arc = arcFromDrag(arcDraft.a, arcDraft.b, gridStep, snap)
          const pts = arcPoints(arc).map((p) => toScreen(p, viewport))
          const c = toScreen(arc.center, viewport)
          return (
            <g pointerEvents="none" fill="none" stroke="#0969da" strokeDasharray="4 3">
              <line x1={c.x} y1={c.y} x2={pts[0].x} y2={pts[0].y} />
              <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} />
            </g>
          )
        })()}
      {curveDraft &&
        !isClick(curveDraft.a, curveDraft.b) &&
        (() => {
          const c = makeCurve(curveDraft.a, curveDraft.b)
          const [p0, p1, p2, p3] = [c.from, c.c1, c.c2, c.to].map((p) => toScreen(p, viewport))
          return (
            <path
              pointerEvents="none"
              fill="none"
              stroke="#0969da"
              strokeDasharray="4 3"
              d={`M${p0.x} ${p0.y} C${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`}
            />
          )
        })()}
    </svg>
  )
}
