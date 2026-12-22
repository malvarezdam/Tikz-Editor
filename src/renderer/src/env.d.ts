/// <reference types="vite/client" />

interface Window {
  /** La pone el preload. No existe si la página se abre en un navegador (desarrollo). */
  api?: import('../../shared/api').Api
}
