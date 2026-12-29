import { formatDate, yearEnd } from '../dates'
import { formatMoney, parseAmount } from '../money'
import type { Check, Filing, Issue } from '../types'
import { list, listYears } from '../words'
import { active, startOf } from './select'

const MAX_NAMED = 4
const AMOUNT_FIELD = { allotment: 'raised_inr', loan: 'amount_inr', 'loan-repaid': 'amount_inr' } as const

const hasYear = ({ kind }: Filing) => kind === 'accounts' || kind === 'annual-return'
const amountOf = ({ kind, raw }: Filing) => {
  const field = AMOUNT_FIELD[kind as keyof typeof AMOUNT_FIELD]
  return field ? parseAmount(raw[field]) : null
}

interface Doubt {
  reason: string
  about: 'date' | 'year' | 'amount'
}

/** Looks for values that cannot be right, or are rare. Every record stays in the list; a doubtful one is not used for growth. */
export const checkPlausible: Check = (filings, { today }) => {
  const issues: Issue[] = []
  const doubts = new Map<number, Doubt>()
  const start = startOf(filings)
  const counted = active(filings)

  const report = (matches: Filing[], doubt: Doubt | null, issue: Pick<Issue, 'code' | 'title' | 'found' | 'action' | 'confirm' | 'outcome' | 'weight'>) => {
    if (!matches.length) return
    if (doubt) for (const { key } of matches) if (!doubts.has(key)) doubts.set(key, doubt)
    const years = doubt?.about === 'year' ? [] : [...new Set(matches.flatMap(({ kind, year }) => (kind === 'accounts' && year ? [year] : [])))]
    issues.push({ ...issue, years, filings: matches.map(({ key }) => key) })
  }
  const name = (matches: Filing[], text: (filing: Filing) => string) => list(matches.map(text), MAX_NAMED)
  const dated = ({ id, filed }: Filing) => `${id} is dated ${formatDate(filed!)}`
  const one = (matches: Filing[], single: string, many: (n: number) => string) => (matches.length === 1 ? single : many(matches.length))

  const futureYear = counted.filter((filing) => hasYear(filing) && yearEnd(filing.year!) > today)
  report(futureYear, { about: 'year', reason: 'This financial year has not ended yet.' }, {
    code: 'future-year',
    title: one(futureYear, 'One filing is for a year that has not ended', (n) => `${n} filings are for years that have not ended`),
    found: `${name(futureYear, ({ id, year }) => `${id} is for ${year}`)}. Today is ${formatDate(today)}.`,
    action: 'We left these out of the yearly story. They are still in the list of filings.',
    confirm: 'Check the financial year on the original form.',
    outcome: 'warning',
    weight: 92,
  })

  const rest = counted.filter(({ key, filed }) => filed && !doubts.has(key))
  const futureDate = rest.filter(({ filed }) => filed! > today)
  report(futureDate, { about: 'date', reason: 'The filing date is in the future.' }, {
    code: 'future-date',
    title: one(futureDate, 'One filing has a date in the future', (n) => `${n} filings have dates in the future`),
    found: `${name(futureDate, dated)}. Today is ${formatDate(today)}.`,
    action: 'We do not trust the date, and we do not use figures from this record to describe growth.',
    confirm: 'Check the filing date on the original form.',
    outcome: 'warning',
    weight: 88,
  })

  const early = rest.filter((filing) => !doubts.has(filing.key) && hasYear(filing) && filing.filed! < yearEnd(filing.year!))
  report(early, { about: 'date', reason: 'It is dated before the financial year ended.' }, {
    code: 'early-filing',
    title: one(early, 'One filing is dated before its year ended', (n) => `${n} filings are dated before their years ended`),
    found: `${name(early, (filing) => `${dated(filing)}, but covers ${filing.year}, which ended on ${formatDate(yearEnd(filing.year!))}`)}.`,
    action: 'Either the date or the year may be wrong, so we do not use these figures to describe growth.',
    confirm: 'Check the filing date and the financial year on the original form.',
    outcome: 'warning',
    weight: 86,
  })

  if (start) {
    const others = rest.filter((filing) => filing.kind !== 'incorporation' && !doubts.has(filing.key))
    const before = others.filter((filing) => filing.filed! < start.filed || (hasYear(filing) && yearEnd(filing.year!) < start.filed))
    if (before.length > 1 && before.length * 2 > others.length) {
      report([start], { about: 'date', reason: 'Most filings are dated before the company started.' }, {
        code: 'start-date',
        title: 'The start date comes after most of the filings',
        found: `${start.id} says the company started on ${formatDate(start.filed)}, but ${before.length} of the ${others.length} other dated filings are earlier.`,
        action: 'We do not use the start date in the story.',
        confirm: 'Check the date the company was registered.',
        outcome: 'warning',
        weight: 87,
      })
    } else {
      const old = before.filter((filing) => hasYear(filing) && yearEnd(filing.year!) < start.filed)
      const text = {
        code: 'before-start',
        title: one(before, 'One filing is from before the company started', (n) => `${n} filings are from before the company started`),
        found: `The company started on ${formatDate(start.filed)}, but ${name(before, (filing) => (old.includes(filing) ? `${filing.id} is for ${filing.year}` : dated(filing)))}.`,
        action: 'We do not trust these dates, and leave them out of the yearly story and the growth figures.',
        confirm: 'Check the dates on the original forms.',
        outcome: 'warning' as const,
        weight: 87,
      }
      const reason = 'It is from before the company started.'
      for (const { key } of old) doubts.set(key, { about: 'year', reason })
      report(before, { about: 'date', reason }, text)
    }
  }

  const accounts = counted.filter(({ figures }) => figures)
  const negative = accounts.filter(({ figures }) => figures!.revenue < 0)
  report(negative, { about: 'amount', reason: 'The filed revenue is below zero.' }, {
    code: 'negative-revenue',
    title: `Revenue is below zero in ${listYears([...new Set(negative.map(({ year }) => year!))])}`,
    found: `${name(negative, ({ id, figures }) => `${id} says revenue was ${formatMoney(figures!.revenue)}`)}. Revenue is money earned from sales, so it is almost never below zero.`,
    action: 'We kept the filed figure, but do not use it to describe growth.',
    confirm: 'Check the sign and the amount on the original form.',
    outcome: 'warning',
    weight: 89,
  })

  const rich = accounts.filter(({ figures }) => figures!.revenue >= 0 && figures!.profit > figures!.revenue)
  report(rich, null, {
    code: 'profit-above-revenue',
    title: `Profit is higher than revenue in ${listYears([...new Set(rich.map(({ year }) => year!))])}`,
    found: `${name(rich, ({ id, figures }) => `${id} says profit was ${formatMoney(figures!.profit)} on revenue of ${formatMoney(figures!.revenue)}`)}.`,
    action: 'We used the figures as filed. This can happen, for example when a company sells property.',
    confirm: 'Ask what else brought in money that year.',
    outcome: 'unusual',
    weight: 58,
  })

  const below = counted.filter((filing) => (amountOf(filing) ?? 0) < 0)
  report(below, { about: 'amount', reason: 'The amount is below zero.' }, {
    code: 'negative-amount',
    title: one(below, 'One amount is below zero', (n) => `${n} amounts are below zero`),
    found: `${name(below, (filing) => `${filing.id} (${filing.form}) says ${formatMoney(amountOf(filing)!)}`)}.`,
    action: 'We kept the record, but do not add its amount to anything.',
    confirm: 'Check the amount on the original form.',
    outcome: 'warning',
    weight: 83,
  })

  const zero = counted.filter((filing) => amountOf(filing) === 0)
  report(zero, null, {
    code: 'zero-amount',
    title: one(zero, 'One amount is zero', (n) => `${n} amounts are zero`),
    found: `${name(zero, (filing) => `${filing.id} (${filing.form}) says ${formatMoney(0)}`)}.`,
    action: 'We kept it as filed. It can be right: for example, bonus shares raise no money.',
    confirm: 'Check that the amount was not left out.',
    outcome: 'unusual',
    weight: 45,
  })

  return {
    issues,
    filings: filings.map((filing) => {
      const doubt = doubts.get(filing.key)
      if (!doubt) return filing
      const unverified = doubt.about === 'amount' || (doubt.about === 'date' && hasYear(filing))
      return { ...filing, use: unverified ? 'unverified' : 'doubtful', doubt: doubt.reason, dateDoubt: doubt.about !== 'amount' }
    }),
  }
}
