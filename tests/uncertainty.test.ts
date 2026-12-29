import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { tellStory } from '../src/domain'
import { figuresCsv, readingJson } from '../src/domain/exports'
import { accounts, open, plain } from './helpers'

const view = open(JSON.parse(readFileSync('public/filings.json', 'utf8')).filings)
const row = (year: string) => view.story.chart.find((item) => item.year === year)!
const chapter = (year: string) => view.story.chapters.find((item) => item.year === year)!

describe('a suggested unit', () => {
  test('never replaces the filed figure', () => {
    expect(row('2023-24')).toMatchObject({
      status: 'verify',
      filed: { unit: 'lakhs', revenue: 891_000, profit: 77_000 },
      suggested: { unit: 'crores', revenue: 89_100_000, profit: 7_700_000 },
    })
    expect(view.filings.find(({ id }) => id === 'S1239')!.raw).toMatchObject({ revenue: 8.91, profit: 0.77, unit: 'lakhs' })
  })

  test('says that a real fall is also possible', () => {
    expect(view.issues[0]).toMatchObject({ code: 'unit-slip', outcome: 'suggested' })
    expect(view.issues[0]!.action).toMatch(/kept the filed figure.*real fall/)
  })

  test('gives no growth into or out of the year', () => {
    expect(row('2023-24').change).toBeNull()
    expect(row('2024-25').change).toBeNull()
    expect(chapter('2023-24').title).toBe('Revenue needs verification')
    expect(plain(chapter('2024-25').body)).toContain('76% above 2022-23, two years earlier')
    expect(chapter('2024-25').body).toContain('Growth from 2023-24 is not confirmed')
  })

  test('leaves no figure based on it anywhere in the story', () => {
    const words = plain(JSON.stringify([view.story.headline, view.story.summary, view.story.turns, view.story.facts.map(({ value, note }) => [value, note]), view.story.chapters.map(({ title }) => title)]))
    expect(words).not.toMatch(/8\.91|\b26%|\b40%/)
  })

  test('does not turn a real one-year collapse into growth', () => {
    const { story } = open([accounts('2019-20', 640), accounts('2020-21', 9), accounts('2021-22', 1100)])
    expect(story.chart[1]!.filed!.revenue).toBe(900_000)
    expect(JSON.stringify(story.chapters)).not.toContain('grew')
  })
})

describe('a figure with no clear explanation', () => {
  test('stays out of the headline when it is the latest year', () => {
    const { story } = open([accounts('2020-21', 400), accounts('2021-22', 500), accounts('2022-23', 6)])
    expect(plain(story.headline)).toBe('Revenue was ₹5 crore in 2021-22. The latest year needs verification')
    expect(story.facts[0]!.note).toBe('As filed, needs verification')
  })
  test('stays out of the headline when it is the first year', () => {
    const { story } = open([accounts('2020-21', 4), accounts('2021-22', 500), accounts('2022-23', 600)])
    expect(plain(story.headline)).toBe('Revenue was ₹6 crore in 2022-23. Earlier years need verification')
  })
  test('makes every year doubtful when the evidence is equal', () => {
    const { story } = open([accounts('2019-20', 400), accounts('2020-21', 5), accounts('2021-22', 6), accounts('2022-23', 700)])
    expect(story.chart.map(({ status }) => status)).toEqual(['verify', 'verify', 'verify', 'verify'])
    expect(story.headline).toBe('The revenue figures need verification')
  })
})

test('an ordinary decline is still reported as a decline', () => {
  const { story, issues } = open([accounts('2020-21', 600), accounts('2021-22', 300), accounts('2022-23', 90)])
  expect(issues).toEqual([])
  expect(plain(story.headline)).toBe('Revenue fell from ₹6 crore to ₹90 lakh in two years')
})

test('two different sets of accounts with no revision mark are not treated as certain', () => {
  const { story } = open([accounts('2019-20', 8), accounts('2020-21', 10), accounts('2020-21', 12, { id: 'B', filed: '2021-12-01' })])
  expect(story.chart[1]).toMatchObject({ status: 'verify', change: null, filed: { revenue: 1_200_000 } })
})

test('keeps the first version of revised accounts', () => {
  expect(row('2021-22')).toMatchObject({ status: 'ok', filed: { revenue: 41_290_000 }, firstFiled: { revenue: 40_290_000, profit: 3_150_000 } })
})

test('accounts that could not be read are not described as absent', () => {
  const { story, issues } = open([accounts('2020-21', 10), accounts('2021-22', 'about forty'), accounts('2022-23', 12)])
  expect(story.chapters[1]!.title).toBe('Accounts could not be read')
  expect(issues.find(({ code }) => code === 'missing-accounts')!.title).toBe('The 2021-22 accounts are in this list, but could not be read')
})

test('counts settled, suggested and unanswered problems separately', () => {
  expect(view.story.summary.at(-1)).toBe('We found nine problems in the filings. We settled four, suggested a correction for one, and four need an answer.')
  expect(open([accounts('2020-21', 10), accounts('2020-21', 10)]).story.summary.at(-1)).toBe('We found one problem in the filings. We settled it.')
})

test('exports keep filed, suggested and status apart', () => {
  const lines = figuresCsv(view.story.chart).split('\r\n')
  expect(lines[0]).toBe('Financial year,Filing,Filed revenue (INR),Filed profit (INR),Suggested revenue (INR),Suggested profit (INR),Status,Profit margin,Revenue change,Note')
  expect(lines[8]).toMatch(/^2023-24,S1239,891000,77000,89100000,7700000,Needs verification,,,/)
  expect(lines[9]).toMatch(/^2024-25,S1266,112460000,10230000,,,As filed,9\.1%,,/)
  const reading = JSON.parse(readingJson(view))
  expect(reading.years[7]).toMatchObject({ status: 'Needs verification', original: { revenue: 8.91, unit: 'lakhs' }, suggestion: { revenue_inr: 89_100_000 }, revenue_change: null })
  expect(reading.years[7].reason).toContain('crores')
})

test('text from a file cannot become a spreadsheet formula', () => {
  const { story } = open([accounts('2020-21', 10, { id: '=HYPERLINK("x")' })])
  expect(figuresCsv(story.chart)).toContain(`"'=HYPERLINK(""x"")"`)
})

test('the source text is kept exactly', () => {
  const text = readFileSync('public/filings.json', 'utf8')
  const result = tellStory(text)
  expect(result.ok && result.view.source).toBe(text)
})

describe('the first year that can be relied on', () => {
  const titles = (filings: object[]) => open(filings).story.chapters.map(({ title }) => plain(title))
  test('is not called the first accounts when earlier ones need verification', () => {
    expect(titles([accounts('2015-16', 3), accounts('2016-17', 4), accounts('2017-18', 500), accounts('2018-19', 600), accounts('2019-20', 700)])).toEqual([
      'Revenue needs verification', 'Revenue needs verification', 'Revenue of ₹5 crore', 'Revenue grew 20%', 'Revenue grew 17%',
    ])
  })
  test('is not called the first accounts when earlier ones could not be read', () => {
    expect(titles([accounts('2019-20', 'about forty'), accounts('2020-21', 50)]).at(-1)).toBe('Revenue of ₹50 lakh')
  })
  test('is still called the first accounts when there are none before it', () => {
    expect(titles([accounts('2019-20', 40), accounts('2020-21', 50)])[0]).toBe('First accounts in this list')
  })
})
