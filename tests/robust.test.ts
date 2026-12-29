import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { tellStory } from '../src/domain'

const original = JSON.parse(readFileSync('public/filings.json', 'utf8'))

function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

const ODD = [
  null, '', 0, -5, 1e300, 'abc', '1,20,000', [], {}, true, '0001-02', '9999-00', '2019-20',
  '31/02/2020', '01/02/2020', '9999-12-31', 'lakhs', 'Revised', 'x'.repeat(5000),
]

test('3,000 randomly damaged files all give a story or a clear message', () => {
  const next = random(7)
  const pick = <T>(items: T[]) => items[Math.floor(next() * items.length)]!
  for (let round = 0; round < 3000; round++) {
    const data = structuredClone(original)
    for (let edit = 0; edit < 1 + next() * 8; edit++) {
      const filing = pick<Record<string, unknown>>(data.filings)
      const action = next()
      if (action < 0.15) data.filings.splice(Math.floor(next() * data.filings.length), 1)
      else if (action < 0.3) data.filings.push(structuredClone(filing))
      else filing[pick(Object.keys(filing))] = pick(ODD)
      if (!data.filings.length) break
    }
    const result = tellStory(JSON.stringify(data))
    if (!result.ok) continue
    const { story, issues } = result.view
    expect(story.chart.length).toBeLessThan(300)
    const words = JSON.stringify([story, issues.map(({ title, found, action, confirm }) => [title, found, action, confirm])])
    expect(words).not.toMatch(/NaN|undefined|Infinity|\[object/)
  }
}, 30_000)

test('a file near the size limit is read in reasonable time', () => {
  const filings = Array.from({ length: 24000 }, (_, i) => ({
    id: `B${i % 12000}`,
    form: i % 2 ? 'Loan registered' : 'Loan repaid',
    filed: `${1990 + (i % 30)}-0${1 + (i % 9)}-1${i % 9}`,
    lender: `Bank ${i % 40}`,
    amount_inr: 1000 + (i % 500),
  }))
  const start = performance.now()
  expect(tellStory(JSON.stringify({ company: 'Big', filings })).ok).toBe(true)
  expect(performance.now() - start).toBeLessThan(3000)
}, 30_000)
