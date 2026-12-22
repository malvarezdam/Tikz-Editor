import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css'
import './app.css'
import { getLang } from '../../shared/i18n'
import App from './App'
import { useDoc } from '@/store/doc'
import { useFile } from '@/store/file'
import { newDoc } from '@/store/prefs'

document.documentElement.lang = getLang()

// El primer dibujo empieza ya con las preferencias guardadas.
useDoc.getState().setDoc(newDoc())
useFile.getState().setSaved(null, useDoc.getState().doc)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
