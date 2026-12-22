import { useState } from 'react'
import { useDoc } from '@/store/doc'
import ArrangePanel from './ArrangePanel'
import LayersPanel from './LayersPanel'
import PropsPanel from './PropsPanel'
import StylePanel from './StylePanel'
import { tr } from '../../../shared/i18n'

/** Panel derecho en dos pestañas. Las dos siguen montadas: un campo a medio escribir no se pierde al cambiar. */
export default function SidePanel() {
  const [tab, setTab] = useState<'props' | 'layers'>('props')
  const count = useDoc((s) => s.doc.elements.length)
  const button = (id: typeof tab, label: string) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
      {label}
    </button>
  )
  return (
    <aside className="sidepanel">
      <div className="side-tabs" role="tablist">
        {button('props', tr('Propiedades'))}
        {button('layers', count > 0 ? tr('Capas ({0})', count) : tr('Capas'))}
      </div>
      <div className="side-body" role="tabpanel" hidden={tab !== 'props'}>
        <PropsPanel />
        <StylePanel />
        <ArrangePanel />
      </div>
      <div className="side-body" role="tabpanel" hidden={tab !== 'layers'}>
        <LayersPanel />
      </div>
    </aside>
  )
}
