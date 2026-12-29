const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const believable = (year: number) => year >= 1800 && year <= 2100

export interface ParsedDate {
  iso: string | null
  style: 'iso' | 'day-first' | 'unreadable'
  ambiguous: boolean
}

function build(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day))
  const real = date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return real && believable(year) ? date.toISOString().slice(0, 10) : null
}

export function parseDate(value: unknown): ParsedDate {
  const text = String(value ?? '').trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (iso) {
    const date = build(Number(iso[1]), Number(iso[2]), Number(iso[3]))
    return { iso: date, style: date ? 'iso' : 'unreadable', ambiguous: false }
  }
  const dayFirst = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text)
  if (dayFirst) {
    const day = Number(dayFirst[1])
    const month = Number(dayFirst[2])
    const date = build(Number(dayFirst[3]), month, day)
    return {
      iso: date,
      style: date ? 'day-first' : 'unreadable',
      ambiguous: date !== null && day <= 12 && day !== month,
    }
  }
  return { iso: null, style: 'unreadable', ambiguous: false }
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`
}

export const yearStart = (label: string) => Number(label.slice(0, 4))

export const yearLabel = (start: number) =>
  `${start}-${String((start + 1) % 100).padStart(2, '0')}`

export function yearOfDate(iso: string): string {
  const [year = 0, month = 1] = iso.split('-').map(Number)
  return yearLabel(month >= 4 ? year : year - 1)
}

export const yearEnd = (label: string) => `${yearStart(label) + 1}-03-31`

export function parseYear(value: unknown): string | null {
  const match = /^(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/.exec(String(value ?? '').trim())
  if (!match) return null
  const start = Number(match[1])
  return believable(start) && Number(match[2]) % 100 === (start + 1) % 100 ? yearLabel(start) : null
}

export function yearsBetween(first: string, last: string): string[] {
  const from = yearStart(first)
  const count = yearStart(last) - from + 1
  return Array.from({ length: Math.max(0, count) }, (_, i) => yearLabel(from + i))
}

/** 30 days after the last date for the yearly shareholders' meeting: 30 September, or 31 December for a new company's first one. */
export const accountsDue = (year: string, first = false) => (first ? `${yearStart(year) + 2}-01-30` : `${yearStart(year) + 1}-10-30`)

/** 60 days after the same meeting. */
export const annualReturnDue = (year: string, first = false) => (first ? `${yearStart(year) + 2}-03-01` : `${yearStart(year) + 1}-11-29`)
