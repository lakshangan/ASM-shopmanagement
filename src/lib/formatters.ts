const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const IN_NUMBER_FORMATTER = new Intl.NumberFormat('en-IN')

export function formatINR(value: number | string | null | undefined, symbol = '₹'): string {
  const num = typeof value === 'string' ? Number.parseFloat(value) : (value ?? 0)
  const safe = Number.isFinite(num) ? num : 0
  if (symbol === '₹') {
    return INR_FORMATTER.format(safe)
  }
  return `${symbol}${IN_NUMBER_FORMATTER.format(Number(safe.toFixed(2)))}`
}

export function formatNumberIN(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? Number.parseFloat(value) : (value ?? 0)
  const safe = Number.isFinite(num) ? num : 0
  return IN_NUMBER_FORMATTER.format(safe)
}

export function formatDateIN(
  dateInput: string | Date | null | undefined,
  timezone = 'Asia/Kolkata'
): string {
  if (!dateInput) return '—'
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: timezone,
  }).format(date)
}

export function formatDateTimeIN(
  dateInput: string | Date | null | undefined,
  timezone = 'Asia/Kolkata'
): string {
  if (!dateInput) return '—'
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: timezone,
  }).format(date)
}

export function getGreeting(date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    }).format(date)
  )
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}
