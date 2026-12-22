import { mixWhite, TINTABLE, XCOLORS } from '@/model/palette'
import { tr } from '../../../shared/i18n'

interface Props {
  label: string
  /** `#rrggbb`, o null = sin color */
  value: string | null
  /** Muestra la opción "sin color". */
  allowNone: boolean
  /** `live` = viene del selector libre, que avisa muchas veces seguidas mientras se arrastra. */
  onChange: (v: string | null, live: boolean) => void
}

/** Muestras de xcolor (fila de colores puros y fila al 20 %), "sin color" y selector libre. */
export default function ColorField({ label, value, allowNone, onChange }: Props) {
  const current = value?.toLowerCase() ?? null
  const swatch = (hex: string, title: string) => (
    <button
      key={title}
      type="button"
      className={'swatch' + (current === hex ? ' active' : '')}
      style={{ background: hex }}
      title={title}
      onClick={() => onChange(hex, false)}
    />
  )

  return (
    <div className="field color-field">
      <span>{label}</span>
      <div className="swatches">
        {allowNone && (
          <button
            type="button"
            className={'swatch swatch-none' + (current === null ? ' active' : '')}
            title={tr('Sin color')}
            onClick={() => onChange(null, false)}
          />
        )}
        {XCOLORS.map((c) => swatch(c.hex, c.name))}
      </div>
      <div className="swatches">
        {TINTABLE.map((c) => swatch(mixWhite(c.hex, 20), `${c.name}!20`))}
        <input
          type="color"
          title={tr('Otro color')}
          value={current ?? '#000000'}
          onChange={(e) => onChange(e.target.value, true)}
        />
      </div>
    </div>
  )
}
