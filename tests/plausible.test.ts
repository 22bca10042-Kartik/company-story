import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { accounts, open, plain } from './helpers'

const TODAY = '2024-06-01'
const start = (filed: string) => ({ id: 'S0', form: 'Incorporation', filed, directors: ['Arvind Rao', 'Meera Joshi'] })
const three = [accounts('2019-20', 100), accounts('2020-21', 120), accounts('2021-22', 150)]
const read = (filings: object[]) => {
  const view = open(filings, TODAY)
  return { ...view, codes: view.issues.map(({ code, outcome }) => `${code}: ${outcome}`), row: (year: string) => view.story.chart.find((item) => item.year === year) }
}

describe('dates that cannot be right', () => {
  test('a future year does not create dozens of missing years', () => {
    const { codes, story, filings } = read([...three, accounts('2090-91', 900)])
    expect(codes).toEqual(['future-year: warning'])
    expect(story.chart).toHaveLength(3)
    expect(plain(story.headline)).toBe('Revenue grew from ₹1 crore to ₹1.5 crore in two years')
    expect(filings.at(-1)!.use).toBe('doubtful')
  })
  test('a future filing date is flagged, and its figures are not used for growth', () => {
    const { codes, row, story } = read([...three, accounts('2022-23', 200, { filed: '2031-10-20' })])
    expect(codes).toEqual(['future-date: warning'])
    expect(row('2022-23')).toMatchObject({ status: 'verify', change: null })
    expect(plain(story.headline)).toContain('The latest year needs verification')
  })
  test('today counts as a real date', () => {
    expect(read([{ id: 'X1', form: 'Director joined', filed: TODAY, name: 'A' }]).codes).toEqual([])
  })
  test('accounts filed before their year ended are flagged', () => {
    expect(read([...three, accounts('2022-23', 200, { filed: '2023-01-15' })]).codes).toEqual(['early-filing: warning'])
  })
  test('a filing before the company started is flagged and left out of the years', () => {
    const { codes, story } = read([start('2019-05-01'), ...three, { id: 'X1', form: 'Director joined', filed: '2012-03-01', name: 'Om Das' }])
    expect(codes).toEqual(['before-start: warning'])
    expect(story.unplaced).toHaveLength(1)
    expect(story.chapters[0]!.year).toBe('2019-20')
  })
  test('when most filings come before the start date, the start date is the doubtful one', () => {
    const { codes, story } = read([start('2023-05-01'), ...three])
    expect(codes).toEqual(['start-date: warning'])
    expect(JSON.stringify([story.summary, story.turns])).not.toMatch(/[Ss]tarted/)
    expect(story.chart.every(({ status }) => status === 'ok')).toBe(true)
  })
})

describe('amounts', () => {
  test('negative revenue needs verification and is not used for growth', () => {
    const { codes, row } = read([accounts('2019-20', 100), accounts('2020-21', -120), accounts('2021-22', 150)])
    expect(codes).toEqual(['negative-revenue: warning'])
    expect([row('2020-21')!.status, row('2021-22')!.change]).toEqual(['verify', null])
  })
  test('profit above revenue is unusual, but still used', () => {
    const { codes, row } = read([accounts('2019-20', 100), accounts('2020-21', 120, { profit: 300 })])
    expect(codes).toEqual(['profit-above-revenue: unusual'])
    expect(row('2020-21')).toMatchObject({ status: 'ok' })
    expect(row('2020-21')!.change).toBeCloseTo(0.2)
  })
  test.each([[0, 'zero-amount: unusual'], [-500000, 'negative-amount: warning']])('money raised of %i is kept and flagged', (raised_inr, code) => {
    const { codes, filings } = read([{ id: 'X1', form: 'Share allotment', filed: '2020-01-01', shares: 100, raised_inr }])
    expect(codes).toEqual([code])
    expect(filings).toHaveLength(1)
  })
  test.each([[0, 'zero-amount: unusual'], [-500000, 'negative-amount: warning']])('a loan of %i gives no balance', (amount_inr, code) => {
    const { codes, story } = read([{ id: 'X1', form: 'Loan registered', filed: '2020-01-01', lender: 'Bank', amount_inr }])
    expect(codes).toEqual([code])
    expect(story.facts[0]).toMatchObject({ label: 'Loan status', value: 'Not confirmed', issue: { code: code.split(':')[0] } })
  })
})

describe('form names', () => {
  test.each([
    ['Financial statements', 'accounts'], ['AOC-4', 'accounts'], ['Form AOC 4', 'accounts'], ['MGT-7', 'annual-return'], ['mgt-7a', 'annual-return'],
    ['PAS-3', 'allotment'], ['CHG-4', 'loan-repaid'], ['ANNUAL RETURN', 'annual-return'],
  ])('%s is understood', (form, kind) => {
    expect(open([accounts('2020-21', 10, { form, shareholders: 2, raised_inr: 1, amount_inr: 1, lender: 'Bank' })]).filings[0]!.kind).toBe(kind)
  })
  test.each(['DIR-12', 'CHG-1', 'AOC-4 CFS', 'Something else'])('%s is listed as not understood', (form) => {
    const { issues, story } = open([...three, { id: 'X1', form, filed: '2022-11-01' }])
    expect(issues.map(({ code, outcome }) => `${code}: ${outcome}`)).toEqual(['unknown-form: open'])
    expect(issues[0]!.found).toContain(form)
    expect(story.summary.join(' ')).not.toContain('no problems')
  })
})

describe('directors', () => {
  const left = (name: string) => read([start('2019-05-01'), { id: 'X1', form: 'Director left', filed: '2020-05-01', name }])
  test('capitals and extra spaces do not make a new person', () => {
    const { codes, story } = left(' ARVIND   RAO ')
    expect(codes).toEqual([])
    expect(story.facts[0]).toMatchObject({ label: 'Directors on record', value: 'Meera Joshi', note: 'Filings up to 1 May 2020' })
  })
  test('a different spelling is not merged', () => {
    expect(left('Arvind Rau').codes).toEqual(['unknown-director: open'])
  })
  test('a doubtful date is never the latest date', () => {
    const { story } = read([start('2019-05-01'), { id: 'X1', form: 'Director joined', filed: '2031-01-01', name: 'Om Das' }])
    expect(story.facts[0]).toMatchObject({ value: 'Arvind Rao and Meera Joshi', note: 'Filings up to 1 May 2019' })
  })
})

describe('usual deadlines', () => {
  const lateIn = (filed: string) => read([start('2019-05-01'), accounts('2019-20', 100, { filed }), accounts('2020-21', 120)]).codes
  test('a new company has longer for its first accounts', () => {
    expect(lateIn('2021-01-20')).toEqual([])
    expect(lateIn('2021-02-10')).toEqual(['late-accounts: open'])
  })
  test('later accounts keep the usual date', () => {
    expect(read([start('2019-05-01'), three[0]!, accounts('2020-21', 120, { filed: '2021-12-20' })]).codes).toEqual(['late-accounts: open'])
  })
})

test('the new checks find nothing extra in Tarangini’s filings', () => {
  const view = open(JSON.parse(readFileSync('public/filings.json', 'utf8')).filings, '2026-12-29')
  expect(view.issues).toHaveLength(9)
  expect(view.story.facts[2]).toMatchObject({ label: 'Directors on record', note: 'Filings up to 30 Oct 2025' })
})

describe('Covid extensions of the yearly meeting', () => {
  const action = (year: string, filed: string, before = true) =>
    plain(read([...(before ? [accounts('2018-19', 100)] : []), accounts(year, 110, { filed })]).issues.find(({ code }) => code === 'late-accounts')!.action)
  const approval = 'This list does not show whether that covered this company, so we do not say the accounts were on time.'

  test('2020-21 needed the Registrar’s approval, which this list does not show', () => {
    const text = action('2020-21', '2021-12-20')
    expect(text).toContain('Registrars could allow up to two more months for the 2020-21 yearly meeting')
    expect(text).toContain(approval)
    expect(text).not.toContain('may have been on time')
  })
  test('2020-21 accounts are still reported, before and after the extended date', () => {
    for (const filed of ['2021-12-20', '2022-03-01']) {
      const { issues } = read([accounts('2019-20', 100), accounts('2020-21', 110, { filed })])
      expect(issues.map(({ code, outcome }) => `${code}: ${outcome}`)).toEqual(['late-accounts: open'])
      expect(issues[0]!.action).toContain(approval)
    }
  })
  test('neither extension is offered for a company’s first accounts', () => {
    for (const [year, filed] of [['2019-20', '2021-03-01'], ['2020-21', '2022-03-01']] as const) expect(action(year, filed, false)).toBe('We used the figures as filed.')
  })
  test('2019-20 accounts filed after the extended date are not called possibly on time', () => {
    expect(action('2019-20', '2021-01-12')).toContain('may have been on time')
    expect(action('2019-20', '2021-03-01')).not.toContain('may have been on time')
  })
  test('other years get no extension text', () => {
    expect(action('2021-22', '2022-12-20')).toBe('We used the figures as filed.')
  })
})
