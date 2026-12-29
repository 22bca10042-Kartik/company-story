import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { tellStory } from '../src/domain'
import { figuresCsv, checklistText } from '../src/domain/exports'

const plain = (text: string) => text.replaceAll('\u00a0', ' ')

const result = tellStory(readFileSync('public/filings.json', 'utf8'))
if (!result.ok) throw new Error('The company file must open')
const { filings, issues, story } = result.view
const year = (label: string) => story.chart.find((row) => row.year === label)!
const issue = (code: string) => issues.find((item) => item.code === code)!

test('finds every problem in the file, most serious first', () => {
  expect(issues.map(({ code, outcome }) => `${code}: ${outcome}`)).toEqual([
    'unit-slip: suggested',
    'missing-accounts: open',
    'loan-order: conflict',
    'revised: fixed',
    'missing-returns: open',
    'mixed-units: fixed',
    'duplicate: fixed',
    'late-accounts: open',
    'date-style: fixed',
  ])
})

test('reads revenue and profit in rupees, as filed', () => {
  expect(story.chart.map(({ filed }) => filed && [filed.revenue, filed.profit])).toEqual([
    [1_840_000, -310_000],
    [9_640_000, 410_000],
    [21_470_000, 1_820_000],
    [19_830_000, -2_260_000],
    null,
    [41_290_000, 2_980_000],
    [63_800_000, 5_400_000],
    [891_000, 77_000],
    [112_460_000, 10_230_000],
  ])
})

test('keeps the suggestion and the first version beside the filed figures', () => {
  expect(year('2023-24').suggested!.revenue).toBe(89_100_000)
  expect(year('2021-22').firstFiled!.revenue).toBe(40_290_000)
})

test('does not compare a year with one that is missing', () => {
  expect(year('2021-22').change).toBeNull()
  expect(year('2022-23').change).toBeCloseTo(0.545, 3)
})

test('uses each filing correctly', () => {
  const use = (id: string) => filings.filter((filing) => filing.id === id).map((filing) => `${filing.filedRaw} ${filing.use}`)
  expect(use('S1081')).toEqual(['29/10/2019 repeat', '2019-10-29 used'])
  expect(use('S1166')).toEqual(['2022-10-27 replaced'])
  expect(use('S1190')).toEqual(['2019-06-30 doubtful'])
  expect(use('S1239')).toEqual(['2024-10-30 unverified'])
})

test('explains the clue in the loan filing number', () => {
  expect(issue('loan-order').found).toContain('between S1171 (15 Dec 2022) and S1204 (29 Oct 2023)')
  expect(story.unplaced).toHaveLength(1)
})

test('does not call the 2024-25 annual return missing', () => {
  expect(issue('missing-returns').title).toBe('Five annual returns are not in this list')
  expect(issue('missing-returns').found).toContain('2018-19 to 2021-22 and 2023-24')
  expect(issue('missing-returns').action).toContain('2024-25')
})

test('tells the story', () => {
  expect(plain(story.headline)).toBe('Revenue grew from ₹18.4 lakh to ₹11.25 crore in eight years')
  expect(story.chapters.map(({ title }) => plain(title))).toEqual([
    'Started with a loss',
    'First profit',
    'Revenue more than doubled',
    'Slipped into a loss',
    'No accounts in this list',
    'Back in profit',
    'Revenue grew 55%',
    'Revenue needs verification',
    'Revenue of ₹11.25 crore',
  ])
  expect(story.facts.map(({ value }) => plain(value))).toEqual(['₹11.25 crore', '₹1.02 crore', 'Meera Joshi and Farah Khan', 'Not confirmed'])
})

test('says the first year was a part year', () => {
  expect(story.chapters.filter(({ body }) => body.includes('part of this year')).map(({ year }) => year)).toEqual(['2016-17'])
})

test('writes the checklist', () => {
  const text = checklistText('Tarangini', issues)
  expect(text.match(/^\d\. .*$/gm)).toEqual([
    '1. 2023-24 may be in crores, not lakhs',
    '2. The 2020-21 accounts are not in this list',
    '3. A loan is marked repaid before it was taken',
    '4. Five annual returns are not in this list',
    '5. The 2019-20 accounts came after the usual date',
  ])
})

test('exports the figures of every year', () => {
  const lines = figuresCsv(story.chart).split('\r\n')
  expect(lines).toHaveLength(10)
  expect(lines[7]).toMatch(/^2022-23,\w+,63800000,5400000,,,As filed,8\.5%,54\.5%,/)
  expect(lines[5]).toBe('2020-21,,,,,,Not in this list,,,The 2020-21 accounts are not in this list')
})
