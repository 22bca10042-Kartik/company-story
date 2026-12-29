import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { tellStory } from '../src/domain'
import { sampleText } from '../src/samples'
import { accounts, open, plain } from './helpers'

const lines = (view: ReturnType<typeof open>) => view.story.turns.map(({ year, text }) => plain(`${year}: ${text}`))

test('the turning points of Tarangini', () => {
  const view = open(JSON.parse(readFileSync('public/filings.json', 'utf8')).filings)
  expect(lines(view)).toEqual([
    '2016-17: Started with Meera Joshi and Arvind Rao as directors. Lost ₹3.1 lakh.',
    '2017-18: First profit, of ₹4.1 lakh.',
    '2018-19: Raised ₹45 lakh from new shares.',
    '2019-20: Lost ₹22.6 lakh. Borrowed ₹1.2 crore from Sample Bank.',
    '2020-21: No accounts in this list. Arvind Rao left and Farah Khan joined as directors.',
    '2021-22: Back in profit, with ₹29.8 lakh.',
    '2023-24: Revenue needs verification.',
    '2024-25: Revenue of ₹11.25 crore and a profit of ₹1.02 crore.',
  ])
  expect(plain(view.story.summary.join(' '))).toBe(
    'It went from a loss of ₹3.1 lakh in 2016-17 to a profit of ₹1.02 crore in 2024-25. We found nine problems in the filings. We settled four, suggested a correction for one, and four need an answer.',
  )
})

test('doubtful amounts are not turning points', () => {
  const view = open([
    accounts('2019-20', 100), accounts('2020-21', 120),
    { id: 'X1', form: 'Share allotment', filed: '2020-05-01', raised_inr: -900000 },
    { id: 'X2', form: 'Loan registered', filed: '2090-05-01', lender: 'Bank', amount_inr: 900000 },
  ])
  expect(lines(view).join(' ')).not.toMatch(/Raised|Borrowed/)
})

test('the profit sentence is left out when an end of the record is not certain', () => {
  const view = open([accounts('2020-21', 400), accounts('2021-22', 500), accounts('2022-23', 6)])
  expect(view.story.summary).toEqual(['We found one problem in the filings. It needs an answer.'])
})

test('a long history is cut to its main points and keeps both ends', () => {
  const result = tellStory(sampleText('long')!)
  if (!result.ok) throw new Error('should open')
  const { turns, chart } = result.view.story
  expect(turns.length).toBeLessThanOrEqual(8)
  expect([turns[0]!.year, turns.at(-1)!.year]).toEqual([chart[0]!.year, chart.at(-1)!.year])
})
