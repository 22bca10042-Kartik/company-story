import { tellStory } from '../src/domain'

export const plain = (text: string) => text.replaceAll('\u00a0', ' ')

export function open(filings: unknown, today?: string) {
  const result = tellStory(JSON.stringify({ company: 'Test', filings }), today)
  if (!result.ok) throw new Error(result.problem.title)
  return result.view
}

export const accounts = (year: string, revenue: unknown, extra: object = {}) => ({
  id: `A${year.slice(0, 4)}`,
  form: 'Accounts',
  filed: `${Number(year.slice(0, 4)) + 1}-10-20`,
  financial_year: year,
  unit: 'lakhs',
  revenue,
  profit: 1,
  ...extra,
})
