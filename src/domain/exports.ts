import type { CompanyView } from '.'
import { marginOf, STATUS_LABEL, type ChartYear } from './story'
import type { Figures, NumberedIssue } from './types'

export const toCheck = (issues: NumberedIssue[]) => issues.filter(({ confirm }) => confirm)

export function checklistText(company: string, issues: NumberedIssue[]): string {
  const items = toCheck(issues).map(({ title, found, confirm }, index) => `${index + 1}. ${title}\n${found}\n→ ${confirm}`)
  return [`Things to check in the filings of ${company}`, ...items].join('\n\n').replaceAll('\u00a0', ' ')
}

function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

const COLUMNS = [
  'Financial year', 'Filing', 'Filed revenue (INR)', 'Filed profit (INR)',
  'Suggested revenue (INR)', 'Suggested profit (INR)', 'Status', 'Profit margin', 'Revenue change', 'Note',
]

const percentOf = (ratio: number) => `${(ratio * 100).toFixed(1)}%`

export function figuresCsv(chart: ChartYear[]): string {
  const rows = chart.map(({ year, id, filed, suggested, status, change, issue }) => {
    const margin = filed && status === 'ok' ? marginOf(filed) : null
    const figures = [year, id, filed?.revenue, filed?.profit, suggested?.revenue, suggested?.profit, STATUS_LABEL[status]].map(cell)
    return [...figures, margin?.replace('−', '-') ?? '', change === null ? '' : percentOf(change), cell(issue?.title)]
  })
  return [COLUMNS, ...rows].map((row) => row.join(',')).join('\r\n')
}

const inRupees = (figures: Figures | null) => figures && { revenue_inr: figures.revenue, profit_inr: figures.profit, unit: figures.unit }

export function readingJson({ company, filings, issues, story }: CompanyView): string {
  const byId = new Map(filings.filter(({ use }) => use !== 'repeat').map((filing) => [filing.key, filing]))
  return JSON.stringify(
    {
      about: 'Our reading of the filings. Suggestions are not verified. The original filings are a separate download.',
      company,
      headline: story.headline,
      years: story.chart.map((row) => {
        const raw = row.key === null ? undefined : byId.get(row.key)?.raw
        return {
          year: row.year,
          filing: row.id,
          status: STATUS_LABEL[row.status],
          original: raw ? { revenue: raw.revenue, profit: raw.profit, unit: raw.unit } : null,
          filed: inRupees(row.filed),
          first_filed: inRupees(row.firstFiled),
          suggestion: inRupees(row.suggested),
          reason: row.reason,
          revenue_change: row.change,
        }
      }),
      problems: issues.map(({ number, title, found, action, confirm, outcome }) => ({ number, title, found, action, check: confirm ?? null, outcome })),
    },
    null,
    2,
  )
}
