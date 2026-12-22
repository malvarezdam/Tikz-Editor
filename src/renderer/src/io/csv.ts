// Lectura de tablas pegadas o de archivos CSV: Excel, hojas de cálculo, texto en columnas y coordenadas de TikZ.

/** Separador de columnas del texto. null = espacios. */
function separator(text: string): string | null {
  const plain = text
    .replace(/"[^"]*"/g, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
  if (plain.some((l) => l.includes('\t'))) return '\t'
  if (plain.some((l) => l.includes(';'))) return ';'
  // La coma separa columnas salvo que parezca decimal: "1,5 2,5".
  if (plain.every((l) => l.includes(',')) && !plain.some((l) => /\d,\d\S*\s+\S*\d/.test(l))) return ','
  return null
}

/** Tabla en filas y celdas (texto, sin comillas ni espacios de sobra). Las filas vacías se saltan. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const tikz = /^\s*\(/.test(src) ? [...src.matchAll(/\(([^)]*)\)/g)] : []
  if (tikz.length > 0) return tikz.map((m) => m[1].split(',').map((c) => c.trim()))
  const sep = separator(src)
  if (sep === null)
    return src
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l !== '')
      .map((l) => l.split(/\s+/))

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endCell = (): void => {
    row.push(cell.trim())
    cell = ''
  }
  const endRow = (): void => {
    endCell()
    if (row.some((c) => c !== '')) rows.push(row)
    row = []
  }
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (src[i + 1] === '"') cell += src[++i]
      else quoted = false
    } else if (ch === '"' && cell.trim() === '') quoted = true
    else if (ch === sep) endCell()
    else if (ch === '\n') endRow()
    else if (ch !== '\r') cell += ch
  }
  endRow()
  return rows
}
