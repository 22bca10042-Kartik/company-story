import { describe, expect, test } from 'vitest'
import { tellStory } from '../src/domain'
import { parseDate, parseYear } from '../src/domain/dates'
import { formatMoney } from '../src/domain/money'
import { sampleText } from '../src/samples'

const open = (filings: unknown) => {
  const result = tellStory(JSON.stringify({ company: 'Test', filings }))
  if (!result.ok) throw new Error(result.problem.title)
  return result.view
}
const accounts = (year: string, revenue: unknown, extra: object = {}) => ({
  id: `A${year.slice(0, 4)}`, form: 'Accounts', filed: `${Number(year.slice(0, 4)) + 1}-10-20`,
  financial_year: year, unit: 'lakhs', revenue, profit: 1, ...extra,
})
const codes = (filings: unknown) => open(filings).issues.map(({ code }) => code)

describe('files that cannot be read', () => {
  test.each([
    ['', 'This file is empty'],
    ['{ "filings": [', 'This file is not valid JSON'],
    ['{"company":"X"}', 'There is no list of filings here'],
    ['null', 'There is no list of filings here'],
    ['42', 'There is no list of filings here'],
    ['x'.repeat(5_000_001), 'This file is too big'],
  ])('%#', (text, title) => {
    const result = tellStory(text)
    expect(result.ok ? 'opened' : result.problem.title).toBe(title)
  })
})

describe('unit slips', () => {
  test('are corrected when both neighbours agree', () => {
    const view = open([accounts('2020-21', 400), accounts('2021-22', 5), accounts('2022-23', 600)])
    expect(view.story.chart[1]!.settled!.revenue).toBe(50_000_000)
  })
  test('are reported but not changed at the end of the record', () => {
    const view = open([accounts('2020-21', 400), accounts('2021-22', 500), accounts('2022-23', 6)])
    expect(view.story.chart[2]!.settled!.revenue).toBe(600_000)
    expect(view.issues.map(({ code }) => code)).toEqual(['huge-jump'])
  })
  test('real growth is left alone', () => {
    expect(codes([accounts('2020-21', 10), accounts('2021-22', 60), accounts('2022-23', 300)])).toEqual([])
  })
})

test('an unmarked second set of accounts is a best reading, not a certainty', () => {
  const view = open([accounts('2020-21', 10), accounts('2020-21', 12, { id: 'A2021', filed: '2021-12-01' })])
  expect(view.issues[0]).toMatchObject({ code: 'revised', outcome: 'assumed' })
  expect(view.story.chart[0]!.settled!.revenue).toBe(1_200_000)
})

test('different filings that share a number are all kept', () => {
  expect(codes([accounts('2020-21', 10), accounts('2021-22', 12, { id: 'A2020' })])).toContain('id-clash')
})

test('a loan with no repayment stays open', () => {
  const view = open([{ id: 'A1', form: 'Loan registered', filed: '2020-01-01', lender: 'Bank', amount_inr: 500000 }])
  expect(view.story.facts[0]).toMatchObject({ label: 'Loans open', value: '₹5\u00a0lakh' })
  expect(view.issues).toEqual([])
})

test('damaged records are skipped and explained', () => {
  const result = tellStory(sampleText('damaged')!)
  if (!result.ok) throw new Error('should open')
  expect(result.view.issues.map(({ code }) => code)).toEqual(['unreadable', 'missing-accounts', 'date-unreadable', 'unknown-director'])
  expect(result.view.issues[0]!.title).toBe('Three records could not be read')
})

test('an empty company opens', () => {
  const view = open([])
  expect(view.story.headline).toBe('No accounts on file yet')
  expect(view.story.chapters).toEqual([])
})

test('a very long file is read quickly', () => {
  const text = sampleText('long')!
  const start = performance.now()
  const result = tellStory(text)
  expect(performance.now() - start).toBeLessThan(1000)
  expect(result.ok && result.view.filings.length).toBeGreaterThan(1000)
  expect(result.ok && result.view.issues).toEqual([])
})

test('dates', () => {
  expect(parseDate('29/10/2019')).toEqual({ iso: '2019-10-29', style: 'day-first', ambiguous: false })
  expect(parseDate('05/04/2019').ambiguous).toBe(true)
  expect(parseDate('2023-02-30').iso).toBeNull()
  expect(parseYear('1999-00')).toBe('1999-00')
  expect(parseYear('2020-22')).toBeNull()
  expect(parseYear('0001-02')).toBeNull()
})

test('money', () => {
  expect(['0', '99999', '100000', '-2260000', '112460000'].map((n) => formatMoney(Number(n)))).toEqual([
    '₹0', '₹99,999', '₹1\u00a0lakh', '−₹22.6\u00a0lakh', '₹11.25\u00a0crore',
  ])
})
