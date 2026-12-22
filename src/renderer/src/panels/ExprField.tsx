import { useEffect, useRef, useState } from 'react'

interface Props {
  label: string
  value: string
  /** Mensaje de error de un texto, o null si vale. */
  check: (text: string) => string | null
  /** Se llama en cada pulsación que deja un texto válido. */
  onChange: (text: string) => void
  id?: string
  placeholder?: string
  wide?: boolean
}

/**
 * Campo para una expresión. El documento solo recibe expresiones válidas: mientras hay un error, el campo se marca
 * en rojo con el motivo y la figura conserva la última que valía.
 */
export default function ExprField({ label, value, check, onChange, id, placeholder, wide }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(value)
  const error = check(draft.trim())
  /** Lo escrito no valía y por eso no se ha guardado. */
  const pending = useRef(false)

  // Cambios de fuera (deshacer, cambiar de tipo): se reflejan salvo mientras se escribe aquí.
  useEffect(() => {
    if (document.activeElement !== ref.current) {
      setDraft(value)
      pending.current = false
    }
  }, [value])

  // Un límite rechazado puede pasar a valer al cambiar el otro: entonces se guarda.
  useEffect(() => {
    if (error === null && pending.current) {
      pending.current = false
      onChange(draft.trim())
    }
  }, [error])

  return (
    <label className={wide ? 'field field-wide' : 'field'}>
      <span>{label}</span>
      <input
        ref={ref}
        id={id}
        type="text"
        className={error ? 'invalid' : undefined}
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => {
          setDraft(e.target.value)
          const text = e.target.value.trim()
          pending.current = check(text) !== null
          if (!pending.current) onChange(text)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
        }}
      />
      {error && <span className="field-error">{error}</span>}
    </label>
  )
}
