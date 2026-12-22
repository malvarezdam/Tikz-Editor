import { useEffect, useRef, useState } from 'react'
import { fmtNum, parseNum } from '@/model/props'

interface Props {
  label: string
  value: number
  /** Se llama en cada pulsación que deja un número válido (coma o punto decimal). */
  onChange: (v: number) => void
}

/** Campo numérico que aplica en vivo. Al salir (o con Intro/Escape) muestra el valor real del elemento. */
export default function NumField({ label, value, onChange }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(fmtNum(value))

  // Si el valor cambia desde fuera (arrastre en el lienzo, deshacer), se refleja salvo mientras se escribe.
  useEffect(() => {
    if (document.activeElement !== ref.current) setText(fmtNum(value))
  }, [value])

  return (
    <label className="field">
      <span>{label}</span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const v = parseNum(e.target.value)
          if (v !== null) onChange(v)
        }}
        onBlur={() => setText(fmtNum(value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
