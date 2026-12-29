import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { open, plain } from './helpers'

const loan = (id: string, filed: string, lakhs: number, lender = 'Canara Bank') => ({ id, form: 'Loan registered', filed, lender, amount_inr: lakhs * 100_000 })
const repaid = (id: string, filed: string, lakhs: number, lender = 'Canara Bank') => ({ id, form: 'Loan repaid', filed, lender, amount_inr: lakhs * 100_000 })

function read(filings: object[]) {
  const { story, issues } = open(filings)
  const fact = story.facts.find(({ label }) => label.startsWith('Loan'))!
  return { label: fact.label, value: plain(fact.value), note: plain(fact.note), codes: issues.map(({ code, outcome }) => `${code}: ${outcome}`), story }
}
const notConfirmed = { label: 'Loan status', value: 'Not confirmed' }

describe('repayments in parts', () => {
  test('leave a balance', () => {
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 4)])).toMatchObject({
      label: 'Loans open', value: '₹6 lakh', note: '₹4 lakh of ₹10 lakh marked as repaid', codes: [],
    })
  })
  test('close the loan only when they add up', () => {
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 4), repaid('L3', '2022-01-01', 6)])).toMatchObject({
      label: 'Loans open', value: 'None', note: 'All loans in this list are marked as repaid', codes: [],
    })
  })
  test('are matched to the loan with that balance', () => {
    expect(read([loan('L1', '2020-01-01', 10), loan('L2', '2020-02-01', 25), repaid('L3', '2021-01-01', 25)])).toMatchObject({ value: '₹10 lakh', codes: [] })
  })
  test('are not called a whole loan in the story', () => {
    const { story } = read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 4)])
    expect(plain(story.chapters.flatMap(({ events }) => events.map(({ text }) => text)).join(' '))).toContain('Repaid ₹4 lakh to Canara Bank.')
  })
})

describe('records that do not agree give no balance', () => {
  test('more repaid than borrowed', () => {
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 90)])).toMatchObject({ ...notConfirmed, codes: ['loan-over: conflict'] })
  })
  test('the last part takes the total too high', () => {
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 7), repaid('L3', '2022-01-01', 7)])).toMatchObject({ ...notConfirmed, codes: ['loan-over: conflict'] })
  })
  test('a part payment that could belong to two loans', () => {
    expect(read([loan('L1', '2020-01-01', 10), loan('L2', '2020-02-01', 25), repaid('L3', '2021-01-01', 4)])).toMatchObject({ ...notConfirmed, codes: ['loan-unclear: open'] })
  })
  test('repaid to a lender with no loan', () => {
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 4, 'Other Bank')])).toMatchObject({ ...notConfirmed, codes: ['unknown-loan: open'] })
  })
  test('repaid before it was taken', () => {
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2019-01-01', 10)])).toMatchObject({ ...notConfirmed, codes: ['loan-order: conflict'] })
  })
})

test('Tarangini’s loan is neither called open nor repaid', () => {
  const view = open(JSON.parse(readFileSync('public/filings.json', 'utf8')).filings)
  const fact = view.story.facts.at(-1)!
  expect(fact).toMatchObject({ ...notConfirmed, note: 'The repayment records do not agree, so we cannot work out a balance', issue: { code: 'loan-order' } })
  const { action, found } = view.issues.find(({ code }) => code === 'loan-order')!
  expect(action).toContain('We cannot say whether the loan is open or repaid')
  expect(found).toContain('the date may have been typed wrong')
  expect(found).not.toContain('probably')
})

describe('CHG-4 reports a charge settled in full', () => {
  const closed = (id: string, filed: string, lakhs: number, form = 'CHG-4') => ({ ...repaid(id, filed, lakhs), form })
  test.each(['CHG-4', 'Form CHG-4', 'Satisfaction of charge'])('%s for less than the loan does not leave an open balance', (form) => {
    const result = read([loan('L1', '2020-01-01', 10), closed('L2', '2021-01-01', 4, form)])
    expect(result).toMatchObject({ ...notConfirmed, codes: ['charge-amount: open'] })
    expect(JSON.stringify(result.story)).not.toContain('₹6\u00a0lakh')
  })
  test('a higher amount does not close the loan or claim too much was repaid', () => {
    expect(read([loan('L1', '2020-01-01', 10), closed('L2', '2021-01-01', 12)])).toMatchObject({ ...notConfirmed, codes: ['charge-amount: open'] })
  })
  test('the full loan amount after a part repayment is not confirmed', () => {
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 4), closed('L3', '2022-01-01', 10)])).toMatchObject({ ...notConfirmed, codes: ['charge-amount: open'] })
  })
  test('closes the loan when the amounts agree', () => {
    expect(read([loan('L1', '2020-01-01', 10), closed('L2', '2021-01-01', 10)])).toMatchObject({ value: 'None', codes: [] })
    expect(read([loan('L1', '2020-01-01', 10), repaid('L2', '2021-01-01', 4), closed('L3', '2022-01-01', 6)])).toMatchObject({ value: 'None', codes: [] })
  })
  test('is described as a settled charge in the story', () => {
    const { story } = read([loan('L1', '2020-01-01', 10), closed('L2', '2021-01-01', 4)])
    expect(plain(story.chapters.at(-1)!.events[0]!.text)).toBe('Reported a loan charge from Canara Bank as settled in full. The form gives ₹4 lakh.')
  })
})
