export function exportToCsv<T extends Record<string, unknown>>(
  filename: string,
  rows: T[],
  columns?: { key: keyof T; label: string }[]
): void {
  if (rows.length === 0) return

  const cols =
    columns ??
    Object.keys(rows[0]).map((key) => ({
      key: key as keyof T,
      label: key,
    }))

  const escapeCell = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val)
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const header = cols.map((c) => escapeCell(c.label)).join(',')
  const body = rows.map((row) => cols.map((c) => escapeCell(row[c.key])).join(',')).join('\n')
  const csv = `${header}\n${body}`

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
