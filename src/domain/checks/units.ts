import { groupBy } from '../group'
import { formatMoney, UNIT_SIZE } from '../money'
import type { Check, Issue, Suggestion, Unit } from '../types'
import { list } from '../words'
import { accountsOf, isReliable, type AccountsFiling } from './select'

const SUSPICIOUS = 10
const BELIEVABLE = 4
const HUGE_JUMP = 30

const UNITS = Object.keys(UNIT_SIZE) as Unit[]
const gap = (a: number, b: number) => Math.exp(Math.abs(Math.log(a / b)))

export const checkMixedUnits: Check = (filings) => {
  const accounts = accountsOf(filings)
  const groups = groupBy(accounts, ({ figures }) => figures.unit)
  if (groups.size < 2) return { filings, issues: [] }

  const usual = [...groups].sort(([, a], [, b]) => b.length - a.length)[0]![0]
  const others = accounts.filter(({ figures }) => figures.unit !== usual)
  return {
    filings,
    issues: [
      {
        code: 'mixed-units',
        title: 'The accounts use different units',
        found: `Most accounts are in ${usual}, but ${list(others.map(({ year, figures }) => `${year} is in ${figures.unit}`), 4)}.`,
        action: 'We converted every figure to rupees before comparing years.',
        outcome: 'fixed',
        weight: 50,
        years: [],
        filings: others.map(({ key }) => key),
      },
    ],
  }
}

/** Groups years by size. If one group is larger, the others are the doubtful ones; if not, all are. */
function doubtfulYears(accounts: AccountsFiling[]): Set<number> {
  const bySize = [...accounts].sort((a, b) => a.figures.revenue - b.figures.revenue)
  const groups: AccountsFiling[][] = []
  for (const filing of bySize) {
    const last = groups.at(-1)?.at(-1)
    if (last && gap(last.figures.revenue, filing.figures.revenue) < SUSPICIOUS) groups.at(-1)!.push(filing)
    else groups.push([filing])
  }
  const most = Math.max(...groups.map(({ length }) => length))
  const trusted = groups.filter(({ length }) => length === most)
  return new Set(accounts.filter((filing) => trusted.length > 1 || !trusted[0]!.includes(filing)).map(({ key }) => key))
}

/** Suggests another unit only when the years on both sides disagree with the filed one. Filed figures never change. */
export const checkUnitSlips: Check = (filings) => {
  const issues: Issue[] = []
  const suggestions = new Map<number, Suggestion>()
  const doubts = new Map<number, string>()
  const accounts = accountsOf(filings).filter((filing) => isReliable(filing) && filing.figures.revenue > 0)

  accounts.forEach((filing, index) => {
    const before = accounts[index - 1]
    const after = accounts[index + 1]
    if (!before || !after) return
    const value = filing.figures.revenue
    const low = Math.min(before.figures.revenue, after.figures.revenue)
    const high = Math.max(before.figures.revenue, after.figures.revenue)
    if (value * SUSPICIOUS >= low && value <= high * SUSPICIOUS) return

    const expected = Math.sqrt(low * high)
    const { unit, revenue, profit } = filing.figures
    const best = UNITS.filter((candidate) => candidate !== unit)
      .map((candidate) => ({ candidate, factor: UNIT_SIZE[candidate] / UNIT_SIZE[unit] }))
      .sort((a, b) => gap(revenue * a.factor, expected) - gap(revenue * b.factor, expected))[0]!
    if (gap(revenue * best.factor, expected) > BELIEVABLE) return

    const figures = {
      unit: best.candidate,
      revenue: Math.round(revenue * best.factor),
      profit: Math.round(profit * best.factor),
    }
    const reason = `The filed revenue is more than ten times ${value < low ? 'smaller' : 'larger'} than in ${before.year} and in ${after.year}. Read in ${best.candidate}, it fits both.`
    suggestions.set(filing.key, { figures, reason })
    doubts.set(filing.key, reason)
    issues.push({
      code: 'unit-slip',
      title: `${filing.year} may be in ${best.candidate}, not ${unit}`,
      found: `${filing.id} says revenue was ${formatMoney(revenue)}. The accounts before it show ${formatMoney(before.figures.revenue)} (${before.year}) and the ones after show ${formatMoney(after.figures.revenue)} (${after.year}).`,
      action: `We kept the filed figure. If it is in ${best.candidate}, revenue was ${formatMoney(figures.revenue)} and ${figures.profit < 0 ? 'the loss' : 'profit'} ${formatMoney(Math.abs(figures.profit))}, which fits the years on both sides. A real ${value < low ? 'fall' : 'rise'} for one year is also possible, so no growth figure uses this year.`,
      confirm: `Check the unit on the original ${filing.id} accounts.`,
      outcome: 'suggested',
      weight: 100,
      years: [filing.year],
      filings: [filing.key],
    })
  })

  const rest = accounts.filter(({ key }) => !suggestions.has(key))
  const jumps = rest.slice(1).flatMap((filing, index) => {
    const before = rest[index]!
    return gap(filing.figures.revenue, before.figures.revenue) < HUGE_JUMP ? [] : [{ before, filing }]
  })
  if (jumps.length) {
    const reason = 'Revenue changes more than thirty times between two years, and the list does not explain why.'
    for (const key of doubtfulYears(rest)) doubts.set(key, reason)
  }
  for (const { before, filing } of jumps) {
    issues.push({
      code: 'huge-jump',
      title: `Revenue changes suddenly in ${filing.year}`,
      found: `It goes from ${formatMoney(before.figures.revenue)} in ${before.year} to ${formatMoney(filing.figures.revenue)}.`,
      action: 'We changed nothing. It could be a real change or a wrong unit, so we do not use the doubtful years to describe growth.',
      confirm: `Check the units on ${before.id} and ${filing.id}.`,
      outcome: 'open',
      weight: 95,
      years: [...new Set([before, filing].filter(({ key }) => doubts.has(key)).map(({ year }) => year))],
      filings: [before.key, filing.key],
    })
  }

  return {
    filings: filings.map((filing) => {
      const doubt = doubts.get(filing.key)
      return doubt ? { ...filing, use: 'unverified', doubt, suggestion: suggestions.get(filing.key) ?? null } : filing
    }),
    issues,
  }
}
