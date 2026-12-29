import { marginOf, type ChartYear } from './story'
import type { NumberedIssue } from './types'

export const toCheck = (issues: NumberedIssue[]) => issues.filter(({ confirm }) => confirm)

export function checklistText(company: string, issues: NumberedIssue[]): string {
  const items = toCheck(issues).map(({ title, found, confirm }, index) => `${index + 1}. ${title}\n${found}\n→ ${confirm}`)
  return [`Things to check in the filings of ${company}`, ...items].join('\n\n').replaceAll('\u00a0', ' ')
}

export function figuresCsv(chart: ChartYear[]): string {
  const rows = chart.map(({ year, settled, issue }) => [
    year,
    settled ? settled.revenue : '',
    settled ? settled.profit : '',
    settled ? (marginOf(settled) ?? '').replace('−', '-') : '',
    issue ? `"${issue.title.replaceAll('"', '""')}"` : '',
  ])
  return [['Financial year', 'Revenue (INR)', 'Profit (INR)', 'Profit margin', 'Note'], ...rows]
    .map((row) => row.join(','))
    .join('\r\n')
}
